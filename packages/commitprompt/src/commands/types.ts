import type { CommandOptions, OptionName } from './options.js'

export interface Command {
  name: string
  options: readonly OptionName[]
  run: (options: CommandOptions) => Promise<number>
  summary: string
}
