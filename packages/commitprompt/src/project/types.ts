export type PackageManager = 'npm' | 'pnpm' | 'yarn'

export type ProjectSetupActionId =
  | 'agent-skill'
  | 'agents-instructions'
  | 'claude-skill'
  | 'commit-script'
  | 'copilot-instructions'
  | 'dependency'
  | 'husky-hook'
  | 'quality-hook'

export interface ProjectSetupAction {
  changed: boolean
  id: ProjectSetupActionId
  path: string
}

export interface ProjectSetupOptions {
  actions?: readonly ProjectSetupActionId[]
  check?: boolean
  cwd: string
  dryRun?: boolean
  packageVersion?: string
}

export interface ProjectSetupResult {
  actions: ProjectSetupAction[]
  changed: boolean
  drift: boolean
  obsolete: string[]
  packageManager: PackageManager
  root: string
}

/** A file that a change was planned from. */
export interface PlannedInput {
  /** The content at that time, or `undefined` when the file did not exist. */
  original: string | undefined
  path: string
}

export interface PendingFile extends PlannedInput {
  executable?: boolean
  source: string
}

export interface HookConfiguration {
  action?: ProjectSetupAction
  file?: PendingFile
}
