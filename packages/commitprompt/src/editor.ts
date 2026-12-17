import { DEFAULT_COMMIT_TYPES } from './constants.js'
import type { CommitType } from './types.js'

export const REPOSITORY_INSTRUCTION_PREFIX = 'Commitprompt repository rules:'
export const ZED_INSTRUCTION_START_MARKER = '[commitprompt:start]'
export const ZED_INSTRUCTION_END_MARKER = '[commitprompt:end]'

export const getCommitMessageInstructions = (
  types: readonly CommitType[],
  scopes: readonly string[] = [],
  scopeRequired = false
): string => {
  const supportedTypes = types.map(type => type.value).join(', ')

  return [
    'Use Conventional Commits.',
    `Format the subject as <type>(<${scopeRequired ? 'scope' : 'optional scope'}>): <description>.`,
    `Use one of these types: ${supportedTypes}.`,
    scopes.length > 0
      ? `Use one of these scopes${scopeRequired ? '' : ' when a scope is appropriate'}: ${scopes.join(', ')}.`
      : '',
    'Write a concise, imperative, lowercase description without a trailing period.',
    'Add a body or footer only when it provides useful context.',
    'Return only the commit message.'
  ]
    .filter(Boolean)
    .join(' ')
}

export const COMMIT_MESSAGE_INSTRUCTIONS = getCommitMessageInstructions(DEFAULT_COMMIT_TYPES)
