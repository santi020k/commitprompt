import process from 'node:process'
import { parseArgs } from 'node:util'

import type { ProjectSetupActionId } from '../project/types.js'
import type { WorkspaceEditor } from '../workspace-editor.js'

interface OptionDefinition {
  description: string
  placeholder?: string
}

export const OPTION_DEFINITIONS = {
  check: { description: 'Exit with status 1 when changes are required, without writing' },
  cwd: { description: 'Use another directory', placeholder: '<path>' },
  'dry-run': { description: 'Preview changes without writing' },
  editor: { description: 'Configure one editor', placeholder: '<zed|vscode>' },
  input: { description: 'Read a file instead of stdin, or - for stdin', placeholder: '<path>' },
  json: { description: 'Print machine-readable output' },
  only: { description: 'Run selected setup actions', placeholder: '<action[,action]>' },
  yes: { description: 'Confirm the Git operation' }
} as const satisfies Record<string, OptionDefinition>

export type OptionName = keyof typeof OPTION_DEFINITIONS

export interface CommandOptions {
  actions: ProjectSetupActionId[]
  check: boolean
  confirm: boolean
  cwd: string
  dryRun: boolean
  editors: WorkspaceEditor[]
  inputPath?: string
  json: boolean
}

const PROJECT_SETUP_ACTIONS = [
  'agent-skill',
  'agents-instructions',
  'claude-skill',
  'commit-script',
  'copilot-instructions',
  'dependency',
  'husky-hook',
  'quality-hook'
] as const satisfies readonly ProjectSetupActionId[]

const isOptionName = (name: string): name is OptionName => Object.hasOwn(OPTION_DEFINITIONS, name)

const parseProjectSetupActions = (
  value: string
): ProjectSetupActionId[] => value.split(',').map(name => {
  const action = PROJECT_SETUP_ACTIONS.find(candidate => candidate === name)

  if (action === undefined) {
    throw new Error(`Unknown project setup action: ${name}`)
  }

  return action
})

const parseEditor = (value: string | undefined): WorkspaceEditor => {
  if (value !== 'zed' && value !== 'vscode') {
    throw new Error('--editor requires zed or vscode.')
  }

  return value
}

type OptionHandler = (options: CommandOptions, value: string) => void

const VALUE_HANDLERS: Partial<Record<OptionName, OptionHandler>> = {
  cwd: (options, value) => {
    options.cwd = value
  },
  editor: (options, value) => {
    options.editors.push(parseEditor(value))
  },
  input: (options, value) => {
    options.inputPath = value
  },
  only: (options, value) => {
    options.actions.push(...parseProjectSetupActions(value))
  }
}

const FLAG_HANDLERS: Partial<Record<OptionName, (options: CommandOptions) => void>> = {
  check: options => {
    options.check = true
  },
  'dry-run': options => {
    options.dryRun = true
  },
  json: options => {
    options.json = true
  },
  yes: options => {
    options.confirm = true
  }
}

interface OptionToken {
  inlineValue: boolean | undefined
  rawName: string
  value: string | undefined
}

const getOptionValue = (
  { inlineValue, rawName, value }: OptionToken
): string => {
  // Reading "--cwd --json" this way means the value was forgotten.
  if (!value || (inlineValue !== true && value.startsWith('--'))) {
    throw new Error(`${rawName} requires a value.`)
  }

  return value
}

const applyOption = (
  options: CommandOptions,
  name: OptionName,
  token: OptionToken
): void => {
  const applyValue = VALUE_HANDLERS[name]

  if (applyValue !== undefined) {
    applyValue(options, getOptionValue(token))

    return
  }

  if (token.value !== undefined) {
    throw new Error(`${token.rawName} does not accept a value.`)
  }

  FLAG_HANDLERS[name]?.(options)
}

const PARSER_OPTIONS = Object.fromEntries(
  Object.keys(OPTION_DEFINITIONS).map(name => [
    name,
    { type: Object.hasOwn(VALUE_HANDLERS, name) ? 'string' as const : 'boolean' as const }
  ])
)

const tokenize = (values: string[]) => parseArgs({
  allowPositionals: true,
  args: values,
  options: PARSER_OPTIONS,
  strict: false,
  tokens: true
}).tokens

/** Finds a help option, without mistaking an option value such as `--input -h` for one. */
export const isHelpRequested = (values: string[]): boolean => tokenize(values).some(
  token => token.kind === 'option' && (token.rawName === '--help' || token.rawName === '-h')
)

export const parseCommandOptions = (
  commandName: string,
  supportedOptions: readonly OptionName[],
  values: string[]
): CommandOptions => {
  const options: CommandOptions = {
    actions: [],
    check: false,
    confirm: false,
    cwd: process.cwd(),
    dryRun: false,
    editors: [],
    json: false
  }

  for (const token of tokenize(values)) {
    if (token.kind === 'option-terminator') continue

    if (token.kind === 'positional') {
      throw new Error(`Unknown argument: ${token.value}`)
    }

    if (!isOptionName(token.name)) {
      throw new Error(`Unknown option: ${token.rawName}`)
    }

    if (!supportedOptions.includes(token.name)) {
      throw new Error(
        `The ${commandName} command does not accept ${token.rawName}.`
      )
    }

    applyOption(options, token.name, token)
  }

  if (options.check && options.dryRun) {
    throw new Error('--check and --dry-run cannot be used together.')
  }

  return options
}
