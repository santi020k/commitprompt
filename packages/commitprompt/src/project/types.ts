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

export interface PendingFile {
  executable?: boolean
  /** The content that the change was planned from, or `undefined` for a new file. */
  original: string | undefined
  path: string
  source: string
}

export interface HookConfiguration {
  action?: ProjectSetupAction
  file?: PendingFile
}
