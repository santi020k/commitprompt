import { describe, expect, expectTypeOf, test } from 'vitest'

import type {
  AutomationCommand,
  CommitAnswers,
  CommitlintClient,
  CommitMessageInput,
  CommitType,
  CreateGitClientOptions,
  GitClient,
  MessageValidation,
  MessageValidator,
  PackageManager,
  ProjectSetupAction,
  ProjectSetupActionId,
  ProjectSetupOptions,
  ProjectSetupResult,
  Prompt,
  RunAutomationOptions,
  RunCommitFlowOptions,
  SetupVSCodeOptions,
  SetupVSCodeResult,
  SetupWorkspaceEditorsOptions,
  SetupWorkspaceEditorsResult,
  SetupZedOptions,
  SetupZedResult,
  WorkspaceEditor,
  WorkspaceEditorAction
} from '../src/index.js'
import * as publicApi from '../src/index.js'

type PublicApiTypes = [
  AutomationCommand,
  CommitAnswers,
  CommitlintClient,
  CommitMessageInput,
  CommitType,
  CreateGitClientOptions,
  GitClient,
  MessageValidation,
  MessageValidator,
  PackageManager,
  Prompt,
  ProjectSetupAction,
  ProjectSetupActionId,
  ProjectSetupOptions,
  ProjectSetupResult,
  RunAutomationOptions,
  RunCommitFlowOptions,
  SetupWorkspaceEditorsOptions,
  SetupWorkspaceEditorsResult,
  SetupVSCodeOptions,
  SetupVSCodeResult,
  SetupZedOptions,
  SetupZedResult,
  WorkspaceEditor,
  WorkspaceEditorAction
]

describe('public API', () => {
  test('keeps the v2 runtime exports stable', () => {
    expectTypeOf<PublicApiTypes>().toBeArray()

    expect(Object.keys(publicApi).sort()).toEqual([
      'COMMIT_MESSAGE_INSTRUCTIONS',
      'DEFAULT_COMMIT_TYPES',
      'createCommitlintValidator',
      'createGitClient',
      'formatCommitMessage',
      'runAutomation',
      'runCli',
      'runCommitFlow',
      'setupProject',
      'setupVSCode',
      'setupWorkspaceEditors',
      'setupZed'
    ])
  })
})
