import { runCli } from '../cli.js'
import { directoryExists } from '../files.js'
import { getErrorMessage } from '../guards.js'
import { writeError, writeOutput } from '../output.js'
import { getInstalledPackageVersion } from '../package-metadata.js'

import { automationCommands } from './automation.js'
import { getCommandHelp, getGroupHelp, getHelp } from './help.js'
import { isHelpRequested, parseCommandOptions } from './options.js'
import { setupCommands } from './setup.js'
import type { Command } from './types.js'

const SETUP_GROUP = 'setup'
const commands: readonly Command[] = [...automationCommands, ...setupCommands]
const isHelpFlag = (value: string | undefined): boolean => value === '--help' || value === '-h'

const runCommand = async (
  command: Command,
  values: string[]
): Promise<number> => {
  if (isHelpRequested(values)) {
    writeOutput(getCommandHelp(command))

    return 0
  }

  try {
    const options = parseCommandOptions(command.name, command.options, values)

    // A mistyped path would otherwise fall back to the default rules.
    if (!await directoryExists(options.cwd)) {
      throw new Error(`Directory not found: ${options.cwd}`)
    }

    return await command.run(options)
  } catch (error) {
    const message = getErrorMessage(error)

    writeError(values.includes('--json') ? JSON.stringify({ error: message }) : message)

    return 1
  }
}

const runSetupGroup = async (values: string[]): Promise<number> => {
  const [target, ...options] = values
  const help = getGroupHelp(SETUP_GROUP, setupCommands)

  if (isHelpFlag(target)) {
    writeOutput(help)

    return 0
  }

  const command = setupCommands.find(
    candidate => candidate.name === `${SETUP_GROUP} ${String(target)}`
  )

  if (command !== undefined) return await runCommand(command, options)

  writeError(
    `${target === undefined ? 'Missing setup target.' : `Unknown setup target: ${target}`}\n\n${help}`
  )

  return 1
}

export const main = async (arguments_: string[]): Promise<number> => {
  const [name, ...values] = arguments_

  if (name === undefined) return await runCli()

  if (isHelpFlag(name)) {
    writeOutput(getHelp(commands))

    return 0
  }

  if (name === '--version' || name === '-v') {
    writeOutput(await getInstalledPackageVersion())

    return 0
  }

  if (name === SETUP_GROUP) return await runSetupGroup(values)

  const command = automationCommands.find(candidate => candidate.name === name)

  if (command !== undefined) return await runCommand(command, values)

  writeError(`Unknown argument: ${arguments_.join(' ')}\n\n${getHelp(commands)}`)

  return 1
}
