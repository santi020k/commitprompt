export interface CommitAnswers {
  body: string
  breaking: string
  issues: string
  scope: string
  subject: string
  type: string
}

/** Commit fields accepted from callers. Only the type and subject are required. */
export type CommitMessageInput = Partial<CommitAnswers> & Pick<CommitAnswers, 'subject' | 'type'>

export interface CommitType {
  description: string
  value: string
}

export interface GitClient {
  commit: (message: string) => void
  hasStagedChanges: () => boolean
}

export interface CreateGitClientOptions {
  silent?: boolean
}

export interface MessageValidation {
  errors: string[]
  valid: boolean
  warnings: string[]
}

export interface MessageValidator {
  validate: (message: string) => Promise<MessageValidation>
}

export interface CommitlintClient extends MessageValidator {
  getScopes: () => Promise<readonly string[]>
  getTypes: () => Promise<readonly CommitType[]>
  isScopeRequired: () => Promise<boolean>
}

export interface Prompt {
  close: () => void
  question: (query: string) => Promise<string>
}

export interface RunCommitFlowOptions {
  error: (message: string) => void
  git: GitClient
  log: (message: string) => void
  prompt: Prompt
  scopeRequired?: boolean
  scopes?: readonly string[]
  /** Offered as the first scope answer; the author accepts it with Enter. */
  suggestedScope?: string
  types?: readonly CommitType[]
  validator: MessageValidator
}

export type AutomationCommand = 'commit' | 'format' | 'instructions' | 'scopes' | 'types' | 'validate'

export interface RunAutomationOptions {
  command: AutomationCommand
  confirm?: boolean
  cwd: string
  error: (message: string) => void
  input?: string
  json?: boolean
  log: (message: string) => void
  /** Ignores Git comments in `validate` input read from a commit message file. */
  stripComments?: boolean
}
