import { writeOutput } from '../output.js'
import { setupProject } from '../project.js'
import { setupVSCode } from '../vscode.js'
import { setupWorkspaceEditors } from '../workspace-editor.js'
import { setupZed } from '../zed.js'

import type { CommandOptions } from './options.js'
import type { Command } from './types.js'

const isPreview = ({ check, dryRun }: CommandOptions): boolean => check || dryRun

const getActionStatus = (changed: boolean, preview: boolean): string => {
  if (!changed) return 'unchanged'

  return preview ? 'would update' : 'updated'
}

const getExitCode = ({ check }: CommandOptions, drift: boolean): number => (check && drift ? 1 : 0)

const runProjectSetup = async (options: CommandOptions): Promise<number> => {
  const result = await setupProject({
    actions: options.actions.length === 0 ? undefined : options.actions,
    check: options.check,
    cwd: options.cwd,
    dryRun: options.dryRun
  })

  if (options.json) {
    writeOutput(JSON.stringify(result))

    return getExitCode(options, result.drift)
  }

  writeOutput(`project root: ${result.root}`)

  for (const action of result.actions) {
    const status = getActionStatus(action.changed, isPreview(options))

    writeOutput(`${status}: ${action.id} (${action.path})`)
  }

  writeOutput(`package manager: ${result.packageManager}`)

  for (const obsolete of result.obsolete) {
    writeOutput(`obsolete configuration: ${obsolete}`)
  }

  return getExitCode(options, result.drift)
}

const runEditorSetup = async (options: CommandOptions): Promise<number> => {
  const result = await setupWorkspaceEditors({
    check: options.check,
    cwd: options.cwd,
    dryRun: options.dryRun,
    ...(options.editors.length === 0 ? {} : { editors: options.editors })
  })

  if (options.json) {
    writeOutput(JSON.stringify(result))

    return getExitCode(options, result.drift)
  }

  for (const action of result.actions) {
    const status = getActionStatus(action.changed, isPreview(options))

    writeOutput(`${status}: ${action.editor} (${action.path})`)
  }

  return getExitCode(options, result.drift)
}

const createGlobalEditorCommand = (
  name: string,
  label: string,
  setup: () => Promise<{ changed: boolean; settingsPath: string }>
): Command => ({
  name,
  options: [],
  run: async () => {
    const { changed, settingsPath } = await setup()

    writeOutput(
      changed
        ? `Configured ${label} commit generation in ${settingsPath}`
        : `${label} commit generation is already configured in ${settingsPath}`
    )

    return 0
  },
  summary: `Configure ${label} commit generation in your user settings`
})

export const setupCommands: readonly Command[] = [
  {
    name: 'setup project',
    options: ['check', 'dry-run', 'json', 'cwd', 'only'],
    run: runProjectSetup,
    summary: 'Configure the repository root with hooks and agent instructions'
  },
  {
    name: 'setup editors',
    options: ['check', 'dry-run', 'json', 'cwd', 'editor'],
    run: runEditorSetup,
    summary: 'Configure tracked Zed and VS Code workspace settings'
  },
  createGlobalEditorCommand('setup zed', 'Zed', () => setupZed()),
  createGlobalEditorCommand('setup vscode', 'VS Code', () => setupVSCode())
]
