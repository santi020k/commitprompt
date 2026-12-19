import process from 'node:process'
import { createInterface } from 'node:readline/promises'

import { DEFAULT_COMMIT_TYPES } from './constants.js'
import { createGitClient } from './git.js'
import { getErrorMessage } from './guards.js'
import { formatCommitMessage } from './message.js'
import { writeError, writeOutput } from './output.js'
import { askAfterFailedCommit, collectCommitAnswers, confirmCommit, confirmRetry } from './prompt.js'
import { acceptSuggestedScope, readSuggestedScope } from './scope-suggestion.js'
import type { CommitAnswers, MessageValidation, Prompt, RunCommitFlowOptions } from './types.js'
import { createCommitlintValidator } from './validator.js'

type ValidationDecision = 'continue' | 'retry' | 'stop'

const getValidationDecision = async (
  validation: MessageValidation,
  prompt: Prompt,
  error: (message: string) => void
): Promise<ValidationDecision> => {
  for (const warning of validation.warnings) error(`warning: ${warning}`)

  if (validation.valid) return 'continue'

  for (const validationError of validation.errors) {
    error(`error: ${validationError}`)
  }

  return (await confirmRetry(prompt, error)) ? 'retry' : 'stop'
}

/**
 * Confirms a valid message, then commits until Git accepts it or the author
 * stops. Returns the exit code, or undefined when the author wants to edit.
 */
const confirmAndCommit = async (
  message: string,
  { error, git, log, prompt }: Pick<RunCommitFlowOptions, 'error' | 'git' | 'log' | 'prompt'>
): Promise<number | undefined> => {
  if (!(await confirmCommit(prompt, error))) {
    log('Commit cancelled.')

    return 0
  }

  for (;;) {
    try {
      git.commit(message)

      return 0
    } catch (caughtError) {
      error(getErrorMessage(caughtError))
    }

    const decision = await askAfterFailedCommit(prompt, error)

    if (decision === 'revise') return undefined

    if (decision === 'quit') {
      log(`Commit not created. Your message:\n\n${message}\n`)

      return 1
    }
  }
}

export const runCommitFlow = async ({
  error,
  git,
  log,
  prompt,
  scopeRequired = false,
  scopes = [],
  suggestedScope = '',
  types = DEFAULT_COMMIT_TYPES,
  validator
}: RunCommitFlowOptions): Promise<number> => {
  try {
    if (!git.hasStagedChanges()) {
      error('No staged changes. Stage the files you want to commit first.')

      return 1
    }

    // Only the first round offers the suggestion, so a scope cleared while revising stays cleared.
    let answers: CommitAnswers = { body: '', breaking: '', issues: '', scope: suggestedScope, subject: '', type: '' }

    for (;;) {
      answers = await collectCommitAnswers(prompt, types, log, error, scopes, answers, scopeRequired)

      const message = formatCommitMessage(answers)

      log(`\n${message}\n`)

      const validation = await validator.validate(message)
      const decision = await getValidationDecision(validation, prompt, error)

      if (decision === 'retry') continue

      if (decision === 'stop') return 1

      const exitCode = await confirmAndCommit(message, { error, git, log, prompt })

      if (exitCode !== undefined) return exitCode
    }
  } catch (caughtError) {
    error(getErrorMessage(caughtError))

    return 1
  } finally {
    prompt.close()
  }
}

export const runCli = async (cwd = process.cwd()): Promise<number> => {
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout
  })

  const validator = createCommitlintValidator(cwd)

  try {
    const [scopes, types, scopeRequired] = await Promise.all([
      validator.getScopes(),
      validator.getTypes(),
      validator.isScopeRequired()
    ])

    const suggestedScope = await acceptSuggestedScope(validator, types[0]?.value, await readSuggestedScope(cwd, scopes))

    return await runCommitFlow({
      error: writeError,
      git: createGitClient(cwd),
      log: writeOutput,
      prompt,
      scopeRequired,
      scopes,
      suggestedScope,
      types,
      validator
    })
  } catch (caughtError) {
    writeError(getErrorMessage(caughtError))

    prompt.close()

    return 1
  }
}
