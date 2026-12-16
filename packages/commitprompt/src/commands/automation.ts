import { readFile } from 'node:fs/promises'
import process from 'node:process'
import { TextDecoder } from 'node:util'

import { runAutomation } from '../automation.js'
import { writeError, writeOutput } from '../output.js'
import type { AutomationCommand } from '../types.js'

import type { CommandOptions, OptionName } from './options.js'
import type { Command } from './types.js'

const readStandardInput = async (): Promise<string> => {
  const decoder = new TextDecoder('utf-8', { ignoreBOM: true })
  let input = ''

  for await (const chunk of process.stdin) {
    if (!Buffer.isBuffer(chunk)) {
      throw new TypeError('Standard input must provide Buffer chunks.')
    }

    input += decoder.decode(chunk, { stream: true })
  }

  input += decoder.decode()

  return input
}

const isFileInput = (inputPath: string | undefined): inputPath is string => inputPath !== undefined && inputPath !== '-'

const readInput = async (inputPath: string | undefined): Promise<string> => isFileInput(inputPath) ?
  await readFile(inputPath, 'utf8') :
  await readStandardInput()

const createAutomationCommand = (
  name: AutomationCommand,
  summary: string,
  options: readonly OptionName[]
): Command => ({
  name,
  options,
  run: async ({ confirm, cwd, inputPath, json }: CommandOptions) => {
    // Reject before reading stdin so an unconfirmed commit never waits for input.
    if (name === 'commit' && !confirm) {
      throw new Error(
        'Non-interactive commits require --yes to confirm the Git operation.'
      )
    }

    return await runAutomation({
      command: name,
      confirm,
      cwd,
      error: writeError,
      input: options.includes('input') ? await readInput(inputPath) : undefined,
      json,
      log: writeOutput,
      // Git hands hooks a message file that can still contain its comments.
      stripComments: isFileInput(inputPath)
    })
  },
  summary
})

export const automationCommands: readonly Command[] = [
  createAutomationCommand(
    'instructions', 'Print commit-generation instructions for this repository', ['json', 'cwd']
  ),
  createAutomationCommand(
    'scopes', 'List the configured commit scopes', ['json', 'cwd']
  ),
  createAutomationCommand(
    'types', 'List the allowed commit types', ['json', 'cwd']
  ),
  createAutomationCommand(
    'format', 'Format structured JSON as a commit message', ['json', 'input']
  ),
  createAutomationCommand(
    'validate', 'Validate a complete commit message', ['json', 'input', 'cwd']
  ),
  createAutomationCommand(
    'commit', 'Format, validate, and commit staged changes', ['yes', 'json', 'input', 'cwd']
  )
]
