import type { CommitAnswers, CommitType, Prompt } from './types.js'

/** Clears a previous optional answer while revising a commit. */
const CLEAR_ANSWER = '-'

const formatQuestion = (
  label: string,
  previous: string,
  clearable = false
): string => {
  if (!previous) return `${label}: `

  const [firstLine = '', ...remainingLines] = previous.split('\n')
  const preview = remainingLines.length > 0 ? `${firstLine} …` : firstLine
  const hint = clearable ? `; ${CLEAR_ANSWER} to clear` : ''

  return `${label} [${preview}${hint}]: `
}

const resolveOptionalAnswer = (answer: string, previous: string): string => {
  if (!answer) return previous

  return previous && answer === CLEAR_ANSWER ? '' : answer
}

const askOptional = async (
  prompt: Prompt,
  label: string,
  previous: string
): Promise<string> => resolveOptionalAnswer(
  (await prompt.question(formatQuestion(label, previous, true))).trim(), previous
)

const askRequired = async (
  prompt: Prompt,
  error: (message: string) => void,
  label: string,
  previous: string
): Promise<string> => {
  for (;;) {
    const answer =
      (await prompt.question(formatQuestion(label, previous))).trim() || previous

    if (answer) return answer

    error('A value is required.')
  }
}

const askYesNo = async (
  prompt: Prompt,
  error: (message: string) => void,
  question: string,
  defaultValue = false
): Promise<boolean> => {
  for (;;) {
    const hint = defaultValue ? '[Y/n]' : '[y/N]'

    const answer = (
      await prompt.question(`${question} ${hint} `)
    ).trim().toLowerCase()

    if (!answer) return defaultValue

    if (answer === 'y' || answer === 'yes') return true

    if (answer === 'n' || answer === 'no') return false

    error('Please answer yes or no.')
  }
}

const askMultiline = async (
  prompt: Prompt,
  label: string,
  previous: string
): Promise<string> => {
  const firstLine =
    (await prompt.question(formatQuestion(label, previous, true))).trim()

  if (!firstLine || (previous && firstLine === CLEAR_ANSWER)) {
    return resolveOptionalAnswer(firstLine, previous)
  }

  const lines = [firstLine]

  for (;;) {
    const line = (await prompt.question('… ')).trim()

    if (!line) return lines.join('\n')

    lines.push(line)
  }
}

const selectType = async (
  prompt: Prompt,
  types: readonly CommitType[],
  log: (message: string) => void,
  error: (message: string) => void,
  previous: string
): Promise<string> => {
  if (types.length === 0) {
    throw new Error('At least one commit type is required.')
  }

  log('Select the type of change:')

  for (const [index, type] of types.entries()) {
    log(`  ${index + 1}. ${type.value.padEnd(8)} ${type.description}`)
  }

  for (;;) {
    const answer =
      (await prompt.question(formatQuestion('Type', previous))).trim().toLowerCase()

    if (!answer && previous) return previous

    const numericSelection = Number(answer)

    const numberedType = Number.isInteger(numericSelection) ?
      types[numericSelection - 1] :
      undefined

    const selected = numberedType ?? types.find(type => type.value.toLowerCase() === answer)

    if (selected) return selected.value

    error(`Choose 1-${types.length} or enter a listed type.`)
  }
}

const findScope = (
  scopes: readonly string[],
  answer: string
): string | undefined => {
  const numericSelection = Number(answer)

  const numberedScope = Number.isInteger(numericSelection) ?
    scopes[numericSelection - 1] :
    undefined

  return numberedScope ??
    scopes.find(scope => scope.toLowerCase() === answer.toLowerCase())
}

const askScopeChoice = async (
  prompt: Prompt,
  scopes: readonly string[],
  error: (message: string) => void,
  previous: string
): Promise<string> => {
  for (;;) {
    const answer = (
      await prompt.question(formatQuestion('Scope (optional)', previous, true))
    ).trim()

    if (!answer || (previous && answer === CLEAR_ANSWER)) {
      return resolveOptionalAnswer(answer, previous)
    }

    const selected = findScope(scopes, answer)

    if (selected) return selected

    error(`Choose 1-${scopes.length}, enter a listed scope, or leave it empty.`)
  }
}

const askRequiredScopeChoice = async (
  prompt: Prompt,
  scopes: readonly string[],
  error: (message: string) => void,
  previous: string
): Promise<string> => {
  for (;;) {
    const answer = (await prompt.question(formatQuestion('Scope', previous))).trim()

    if (!answer && previous) return previous

    if (!answer) {
      error('A value is required.')

      continue
    }

    const selected = findScope(scopes, answer)

    if (selected) return selected

    error(`Choose 1-${scopes.length} or enter a listed scope.`)
  }
}

const selectScope = async (
  prompt: Prompt,
  scopes: readonly string[],
  log: (message: string) => void,
  error: (message: string) => void,
  previous: string,
  required: boolean
): Promise<string> => {
  if (scopes.length === 0) {
    return required ?
      await askRequired(prompt, error, 'Scope', previous) :
      await askOptional(prompt, 'Scope (optional)', previous)
  }

  log('Select the scope of change:')

  for (const [index, scope] of scopes.entries()) {
    log(`  ${index + 1}. ${scope}`)
  }

  return required ?
    await askRequiredScopeChoice(prompt, scopes, error, previous) :
    await askScopeChoice(prompt, scopes, error, previous)
}

const EMPTY_ANSWERS: CommitAnswers = {
  body: '',
  breaking: '',
  issues: '',
  scope: '',
  subject: '',
  type: ''
}

export const collectCommitAnswers = async (
  prompt: Prompt,
  types: readonly CommitType[],
  log: (message: string) => void,
  error: (message: string) => void,
  scopes: readonly string[] = [],
  previous: CommitAnswers = EMPTY_ANSWERS,
  scopeRequired = false
): Promise<CommitAnswers> => {
  const type = await selectType(prompt, types, log, error, previous.type)

  const scope = await selectScope(
    prompt, scopes, log, error, previous.scope, scopeRequired
  )

  const subject = await askRequired(
    prompt, error, 'Short imperative description', previous.subject
  )

  const body = await askMultiline(
    prompt, 'Longer description (optional; finish with an empty line)', previous.body
  )

  const isBreaking = await askYesNo(
    prompt, error, 'Does this include a breaking change?', previous.breaking.length > 0
  )

  const breaking = isBreaking ?
    await askRequired(prompt, error, 'Describe the breaking change', previous.breaking) :
    ''

  const issues = await askOptional(
    prompt, 'Issue references (optional, e.g. "Closes #123")', previous.issues
  )

  return { body, breaking, issues, scope, subject, type }
}

export const confirmCommit = (
  prompt: Prompt,
  error: (message: string) => void
): Promise<boolean> => askYesNo(prompt, error, 'Create this commit?')

export const confirmRetry = (
  prompt: Prompt,
  error: (message: string) => void
): Promise<boolean> => askYesNo(prompt, error, 'Revise this commit?', true)

export type FailedCommitDecision = 'quit' | 'retry' | 'revise'

/** Asks what to do with a finished message after Git or a hook rejects it. */
export const askAfterFailedCommit = async (
  prompt: Prompt,
  error: (message: string) => void
): Promise<FailedCommitDecision> => {
  for (;;) {
    const answer = (
      await prompt.question('Retry, edit the message, or quit? [R/e/q] ')
    ).trim().toLowerCase()

    if (!answer || answer === 'r' || answer === 'retry') return 'retry'

    if (answer === 'e' || answer === 'edit') return 'revise'

    if (answer === 'q' || answer === 'quit') return 'quit'

    error('Please answer retry, edit, or quit.')
  }
}
