import { join } from 'node:path'

import {
  getCommitMessageInstructions,
  REPOSITORY_INSTRUCTION_PREFIX,
  ZED_INSTRUCTION_END_MARKER,
  ZED_INSTRUCTION_START_MARKER
} from './editor.js'
import { createCommitlintValidator } from './validator.js'
import { setupVSCode } from './vscode.js'
import { setupZed } from './zed.js'

export type WorkspaceEditor = 'vscode' | 'zed'

export interface WorkspaceEditorAction {
  changed: boolean
  editor: WorkspaceEditor
  path: string
}

export interface SetupWorkspaceEditorsOptions {
  check?: boolean
  cwd: string
  dryRun?: boolean
  editors?: readonly WorkspaceEditor[]
}

export interface SetupWorkspaceEditorsResult {
  actions: WorkspaceEditorAction[]
  changed: boolean
  drift: boolean
  instructions: string
}

const isWorkspaceEditor = (value: string): value is WorkspaceEditor => value === 'vscode' || value === 'zed'

const getSelectedEditors = (editors: readonly string[]): ReadonlySet<WorkspaceEditor> => {
  if (editors.length === 0) {
    throw new Error('Workspace editor setup requires at least one editor.')
  }

  const unknownEditor = editors.find(editor => !isWorkspaceEditor(editor))

  if (unknownEditor !== undefined) {
    throw new Error(`Unsupported workspace editor: ${unknownEditor}`)
  }

  return new Set(editors.filter(isWorkspaceEditor))
}

interface WorkspaceEditorSetup {
  editor: WorkspaceEditor
  run: (check: boolean) => Promise<{ changed: boolean; settingsPath: string }>
}

const createEditorSetups = (
  selectedEditors: ReadonlySet<WorkspaceEditor>,
  cwd: string,
  instructions: string
): WorkspaceEditorSetup[] => {
  const setups: WorkspaceEditorSetup[] = []

  if (selectedEditors.has('vscode')) {
    const settingsPath = join(cwd, '.vscode', 'settings.json')

    setups.push({
      editor: 'vscode',
      run: check => setupVSCode({ check, instructions, settingsPath })
    })
  }

  if (selectedEditors.has('zed')) {
    const settingsPath = join(cwd, '.zed', 'settings.json')

    const zedInstructions = `${ZED_INSTRUCTION_START_MARKER}\n${instructions}\n${ZED_INSTRUCTION_END_MARKER}`

    setups.push({
      editor: 'zed',
      run: check =>
        setupZed({
          check,
          instructions: zedInstructions,
          settingsPath
        })
    })
  }

  return setups
}

export const setupWorkspaceEditors = async ({
  check = false,
  cwd,
  dryRun = false,
  editors = ['vscode', 'zed']
}: SetupWorkspaceEditorsOptions): Promise<SetupWorkspaceEditorsResult> => {
  const selectedEditors = getSelectedEditors(editors)
  const validator = createCommitlintValidator(cwd)

  const [types, scopes, scopeRequired] = await Promise.all([
    validator.getTypes(),
    validator.getScopes(),
    validator.isScopeRequired()
  ])

  const generated = getCommitMessageInstructions(types, scopes, scopeRequired)
  const instructions = `${REPOSITORY_INSTRUCTION_PREFIX} ${generated}`
  const analyzeOnly = check || dryRun
  const setups = createEditorSetups(selectedEditors, cwd, instructions)

  for (const setup of setups) {
    await setup.run(true)
  }

  const actions: WorkspaceEditorAction[] = []

  for (const setup of setups) {
    const result = await setup.run(analyzeOnly)

    actions.push({
      changed: result.changed,
      editor: setup.editor,
      path: result.settingsPath
    })
  }

  const drift = actions.some(action => action.changed)

  return {
    actions,
    changed: !analyzeOnly && drift,
    drift,
    instructions
  }
}
