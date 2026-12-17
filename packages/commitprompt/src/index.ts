export { runAutomation } from './automation.js'
export { runCli, runCommitFlow } from './cli.js'
export { DEFAULT_COMMIT_TYPES } from './constants.js'
export { COMMIT_MESSAGE_INSTRUCTIONS } from './editor.js'
export { createGitClient } from './git.js'
export { formatCommitMessage } from './message.js'
export type {
  PackageManager,
  ProjectSetupAction,
  ProjectSetupActionId,
  ProjectSetupOptions,
  ProjectSetupResult
} from './project/types.js'
export { setupProject } from './project.js'
export type {
  AutomationCommand,
  CommitAnswers,
  CommitlintClient,
  CommitMessageInput,
  CommitType,
  CreateGitClientOptions,
  GitClient,
  MessageValidation,
  MessageValidator,
  Prompt,
  RunAutomationOptions,
  RunCommitFlowOptions
} from './types.js'
export { createCommitlintValidator } from './validator.js'
export type {
  SetupVSCodeOptions,
  SetupVSCodeResult
} from './vscode.js'
export { setupVSCode } from './vscode.js'
export type {
  SetupWorkspaceEditorsOptions,
  SetupWorkspaceEditorsResult,
  WorkspaceEditor,
  WorkspaceEditorAction
} from './workspace-editor.js'
export { setupWorkspaceEditors } from './workspace-editor.js'
export type {
  SetupZedOptions,
  SetupZedResult
} from './zed.js'
export { setupZed } from './zed.js'
