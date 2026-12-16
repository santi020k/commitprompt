import { stripGitComments } from './edited-message.js'
import { getCommitMessageInstructions } from './editor.js'
import { createGitClient, getCommentCleanup, getCommentString } from './git.js'
import { getErrorMessage, isRecord } from './guards.js'
import { formatCommitMessage } from './message.js'
import type {
  CommitAnswers,
  MessageValidation,
  RunAutomationOptions
} from './types.js'
import { createCommitlintValidator } from './validator.js'

const INPUT_FIELDS: ReadonlySet<string> = new Set<keyof CommitAnswers>([
  'type',
  'scope',
  'subject',
  'body',
  'breaking',
  'issues'
])

const parseCommitAnswers = (input: string): CommitAnswers => {
  let value: unknown

  try {
    value = JSON.parse(input)
  } catch {
    throw new Error('Input must be a valid JSON object.')
  }

  if (!isRecord(value)) {
    throw new TypeError('Input must be a JSON object.')
  }

  const unknownFields = Object.keys(value).filter(key => !INPUT_FIELDS.has(key))

  if (unknownFields.length > 0) {
    throw new Error(
      `Unknown input field: ${unknownFields.join(', ')}. ` +
      `Supported fields: ${[...INPUT_FIELDS].join(', ')}.`
    )
  }

  const getRequired = (key: keyof CommitAnswers): string => {
    const answer = value[key]

    if (typeof answer !== 'string') {
      throw new TypeError(`Input field "${key}" must be a string.`)
    }

    return answer
  }

  const getOptional = (key: keyof CommitAnswers): string => value[key] === undefined ? '' : getRequired(key)

  const answers: CommitAnswers = {
    body: getOptional('body'),
    breaking: getOptional('breaking'),
    issues: getOptional('issues'),
    scope: getOptional('scope'),
    subject: getRequired('subject'),
    type: getRequired('type')
  }

  if (answers.type.trim().length === 0) {
    throw new Error('Input field "type" must not be empty.')
  }

  if (answers.subject.trim().length === 0) {
    throw new Error('Input field "subject" must not be empty.')
  }

  return answers
}

const printValidation = (
  validation: MessageValidation,
  json: boolean,
  log: (message: string) => void,
  error: (message: string) => void
): void => {
  if (json) {
    log(JSON.stringify(validation))

    return
  }

  for (const warning of validation.warnings) error(`warning: ${warning}`)

  for (const validationError of validation.errors) {
    error(`error: ${validationError}`)
  }

  if (validation.valid) {
    log('Commit message is valid.')

    return
  }

  error('Commit blocked: the message does not satisfy this repository\'s rules.')

  error(
    'Correct the message in Zed or VS Code and retry. ' +
    'Run commitprompt validate --input <path> to verify it first; never bypass Git hooks.'
  )
}

const requireInput = (input: string | undefined): string => {
  if (input === undefined || input.trim().length === 0) {
    throw new Error('This command requires input from stdin or --input <path>.')
  }

  return input
}

type NormalizedAutomationOptions = Omit<
  RunAutomationOptions,
  'confirm' | 'json' | 'stripComments'
> & {
  confirm: boolean
  json: boolean
  stripComments: boolean
}

const runInstructions = async ({
  cwd,
  json,
  log
}: NormalizedAutomationOptions): Promise<number> => {
  const validator = createCommitlintValidator(cwd)

  const [scopes, types, scopeRequired] = await Promise.all([
    validator.getScopes(),
    validator.getTypes(),
    validator.isScopeRequired()
  ])

  const instructions = getCommitMessageInstructions(types, scopes, scopeRequired)

  log(json ? JSON.stringify({ instructions }) : instructions)

  return 0
}

const runScopes = async ({
  cwd,
  json,
  log
}: NormalizedAutomationOptions): Promise<number> => {
  const scopes = await createCommitlintValidator(cwd).getScopes()

  log(json ? JSON.stringify({ scopes }) : scopes.join('\n'))

  return 0
}

const runTypes = async ({
  cwd,
  json,
  log
}: NormalizedAutomationOptions): Promise<number> => {
  const types = await createCommitlintValidator(cwd).getTypes()

  log(json ?
    JSON.stringify({ types }) :
    types
      .map(type => `${type.value}\t${type.description}`)
      .join('\n'))

  return 0
}

const cleanMessageFile = (source: string, cwd: string): string => {
  const commentString = getCommentString(cwd)

  return stripGitComments(source, commentString, getCommentCleanup(cwd, source, commentString))
}

const runValidation = async ({
  cwd,
  error,
  input,
  json,
  log,
  stripComments
}: NormalizedAutomationOptions): Promise<number> => {
  const source = requireInput(input).trimEnd()
  const message = stripComments ? cleanMessageFile(source, cwd) : source

  if (message === '') {
    throw new Error('The commit message is empty once Git comments are removed.')
  }

  const validator = createCommitlintValidator(cwd)
  const validation = await validator.validate(message)

  printValidation(validation, json, log, error)

  return validation.valid ? 0 : 1
}

const getFormattedMessage = (
  input: string | undefined
): string => formatCommitMessage(parseCommitAnswers(requireInput(input)))

const runFormat = ({
  input,
  json,
  log
}: NormalizedAutomationOptions): number => {
  const message = getFormattedMessage(input)

  log(json ? JSON.stringify({ message }) : message)

  return 0
}

const runCommit = async ({
  confirm,
  cwd,
  error,
  input,
  json,
  log
}: NormalizedAutomationOptions): Promise<number> => {
  if (!confirm) {
    throw new Error(
      'Non-interactive commits require --yes to confirm the Git operation.'
    )
  }

  const message = getFormattedMessage(input)
  const validation = await createCommitlintValidator(cwd).validate(message)

  if (!validation.valid) {
    if (json) {
      log(JSON.stringify({ committed: false, message, validation }))
    } else {
      printValidation(validation, false, log, error)
    }

    return 1
  }

  const git = createGitClient(cwd, { silent: true })

  if (!git.hasStagedChanges()) {
    throw new Error('No staged changes. Stage the files you want to commit first.')
  }

  git.commit(message)

  log(json ?
    JSON.stringify({ committed: true, message, validation }) :
    `Created commit:\n${message}`)

  return 0
}

const runAutomationAction = async (
  options: NormalizedAutomationOptions
): Promise<number> => {
  switch (options.command) {
    case 'commit': {
      return await runCommit(options)
    }

    case 'format': {
      return runFormat(options)
    }

    case 'instructions': {
      return await runInstructions(options)
    }

    case 'scopes': {
      return await runScopes(options)
    }

    case 'types': {
      return await runTypes(options)
    }

    case 'validate': {
      return await runValidation(options)
    }
  }
}

export const runAutomation = async ({
  command,
  confirm = false,
  cwd,
  error,
  input,
  json = false,
  log,
  stripComments = false
}: RunAutomationOptions): Promise<number> => {
  try {
    return await runAutomationAction({
      command,
      confirm,
      cwd,
      error,
      input,
      json,
      log,
      stripComments
    })
  } catch (caughtError) {
    const message = getErrorMessage(caughtError)

    error(json ? JSON.stringify({ error: message }) : message)

    return 1
  }
}
