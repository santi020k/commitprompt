import { homedir } from 'node:os'
import { posix, win32 } from 'node:path'
import process from 'node:process'

import {
  applyEdits,
  modify
} from 'jsonc-parser'

import {
  COMMIT_MESSAGE_INSTRUCTIONS,
  ZED_INSTRUCTION_END_MARKER,
  ZED_INSTRUCTION_START_MARKER
} from './editor.js'
import { writeFileAtomically } from './files.js'
import { findGuardedSection } from './guarded-section.js'
import { isRecord } from './guards.js'
import { parseSettings, readSettings } from './settings.js'

export interface ResolveZedSettingsPathOptions {
  env?: NodeJS.ProcessEnv
  homeDirectory?: string
  platform?: NodeJS.Platform
}

export interface SetupZedOptions extends ResolveZedSettingsPathOptions {
  check?: boolean
  instructions?: string
  settingsPath?: string
}

export interface SetupZedResult {
  changed: boolean
  settingsPath: string
}

export const resolveZedSettingsPath = ({
  env = process.env,
  homeDirectory = homedir(),
  platform = process.platform
}: ResolveZedSettingsPathOptions = {}): string => {
  if (platform === 'win32') {
    return win32.join(
      env.APPDATA ?? win32.join(homeDirectory, 'AppData', 'Roaming'), 'Zed', 'settings.json'
    )
  }

  if (platform === 'linux' || platform === 'freebsd') {
    return posix.join(
      env.XDG_CONFIG_HOME ?? posix.join(homeDirectory, '.config'), 'zed', 'settings.json'
    )
  }

  return posix.join(homeDirectory, '.config', 'zed', 'settings.json')
}

const COMMIT_MESSAGE_INSTRUCTIONS_SETTING = 'agent.commit_message_instructions'

const getExistingInstructions = (source: string): string | undefined => {
  const settings = parseSettings(source, 'Zed', {
    allowTrailingComma: true
  })

  if (settings === undefined) return undefined

  if (!isRecord(settings)) {
    throw new TypeError('Zed settings must be a JSON object.')
  }

  const agent = settings.agent

  if (agent === undefined) return undefined

  if (!isRecord(agent)) {
    throw new TypeError('agent must be an object in Zed settings.')
  }

  const existingInstructions = agent.commit_message_instructions

  if (existingInstructions === undefined) return undefined

  if (typeof existingInstructions !== 'string') {
    throw new TypeError(
      `${COMMIT_MESSAGE_INSTRUCTIONS_SETTING} must be a string in Zed settings.`
    )
  }

  return existingInstructions
}

const findManagedInstructions = (existingInstructions: string) => findGuardedSection(
  existingInstructions, ZED_INSTRUCTION_START_MARKER, ZED_INSTRUCTION_END_MARKER, 'Cannot update an incomplete guarded section in Zed settings.'
)

const combineInstructions = (
  existingInstructions: string,
  instructions: string
): string => {
  if (!existingInstructions.trim()) return instructions

  const range = findManagedInstructions(existingInstructions)

  return range !== undefined && instructions.includes(ZED_INSTRUCTION_START_MARKER) ?
    `${existingInstructions.slice(0, range.start)}${instructions}${existingInstructions.slice(range.end)}` :
    `${existingInstructions.trim()}\n\n${instructions}`
}

export const setupZed = async (
  options: SetupZedOptions = {}
): Promise<SetupZedResult> => {
  const settingsPath = options.settingsPath ??
    resolveZedSettingsPath(options)

  const source = await readSettings(settingsPath)
  const existingInstructions = getExistingInstructions(source)
  const instructions = options.instructions ?? COMMIT_MESSAGE_INSTRUCTIONS

  if (existingInstructions !== undefined) {
    findManagedInstructions(existingInstructions)
  }

  if (existingInstructions?.includes(instructions)) {
    return { changed: false, settingsPath }
  }

  const combined = existingInstructions === undefined ?
    instructions :
    combineInstructions(existingInstructions, instructions)

  const edits = modify(
    source, ['agent', 'commit_message_instructions'], combined, {
      formattingOptions: {
        eol: source.includes('\r\n') ? '\r\n' : '\n',
        insertSpaces: true,
        tabSize: 2
      }
    }
  )

  if (!options.check) {
    await writeFileAtomically(settingsPath, applyEdits(source, edits))
  }

  return { changed: true, settingsPath }
}
