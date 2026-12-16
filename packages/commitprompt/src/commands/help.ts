import { OPTION_DEFINITIONS, type OptionName } from './options.js'
import type { Command } from './types.js'

const getOptionLabel = (name: OptionName): string => {
  const definition = OPTION_DEFINITIONS[name]

  return 'placeholder' in definition ?
    `--${name} ${definition.placeholder}` :
    `--${name}`
}

const getUsage = (command: Command): string => {
  const options = command.options.map(name => name === 'yes' ?
    '--yes' :
    `[${getOptionLabel(name)}]`)

  return ['commitprompt', command.name, ...options].join(' ')
}

const formatRows = (rows: readonly (readonly [string, string])[]): string => {
  const width = Math.max(...rows.map(([label]) => label.length))

  return rows
    .map(([label, description]) => `  ${label.padEnd(width)}  ${description}`)
    .join('\n')
}

export const getCommandHelp = (command: Command): string => `${command.summary}.

Usage:
  ${getUsage(command)}

Options:
${formatRows([
  ...command.options.map(
    name => [getOptionLabel(name), OPTION_DEFINITIONS[name].description] as const
  ),
  ['--help', 'Show this help']
])}`

export const getGroupHelp = (
  group: string,
  commands: readonly Command[]
): string => `Usage:
  commitprompt ${group} <target> [options]

Commands:
${formatRows(commands.map(command => [command.name, command.summary]))}

Run commitprompt ${group} <target> --help for its options.`

export const getHelp = (commands: readonly Command[]): string => `Commitprompt

A focused prompt for Conventional Commits.

Usage:
  commitprompt
  commitprompt <command> [options]
  commitprompt --help
  commitprompt --version

Commands:
${formatRows(commands.map(command => [command.name, command.summary]))}

Run commitprompt <command> --help for its options.

Without a command, Commitprompt guides you through committing staged changes.
It uses Conventional Commits rules by default and honors Commitlint
configuration from the current repository.

The format and commit commands read structured JSON from stdin by default.
Validate reads a complete commit message.`
