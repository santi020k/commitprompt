import type { ParserPreset, UserConfig } from '@commitlint/types'

import { isRecord } from '../guards.js'

import { importModule, resolveModule } from './modules.js'

interface ParserFactoryResult {
  parser?: unknown
  parserOpts?: unknown
}

type ParserFactory = (
  callback: (
    error: unknown,
    result?: ParserFactoryResult
  ) => void
) => ParserFactoryResult | Promise<ParserFactoryResult> | undefined

const toError = (value: unknown): Error => value instanceof Error ? value : new Error(String(value))

const isParserFactory = (
  value: unknown
): value is ParserFactory => typeof value === 'function'

export const loadConfiguredParserPreset = async (
  parserPreset: UserConfig['parserPreset'],
  cwd: string
): Promise<UserConfig['parserPreset']> => {
  if (typeof parserPreset !== 'string') return parserPreset

  const resolved = resolveModule(parserPreset, cwd)
  const parserOptions = await importModule(parserPreset, cwd)

  return {
    name: parserPreset,
    parserOpts: parserOptions,
    path: resolved
  }
}

export const applyParserPreset = (
  configuration: UserConfig,
  parserPreset: UserConfig['parserPreset']
): UserConfig => parserPreset === undefined ?
  configuration :
  {
    ...configuration,
    parserPreset
  }

export const executeParserFactory = async (
  factory: ParserFactory
): Promise<unknown> => await new Promise((resolve, reject) => {
  const callback = (
    error: unknown,
    result?: ParserFactoryResult
  ): void => {
    if (error) {
      reject(toError(error))

      return
    }

    resolve(result?.parserOpts)
  }

  try {
    const result = factory(callback)

    if (result !== undefined) {
      Promise.resolve(result)
        .then(value => value.parserOpts ?? value.parser)
        .then(resolve)
        .catch((error: unknown) => {
          reject(toError(error))

          return undefined
        })
    }
  } catch (error) {
    reject(toError(error))
  }
})

export const loadParserOptions = async (
  pending: UserConfig['parserPreset']
): Promise<ParserPreset | undefined> => {
  const parserPreset = await pending

  if (!isRecord(parserPreset)) return undefined

  let parserOptions = await parserPreset.parserOpts

  if (
    typeof parserPreset.name === 'string' &&
    parserPreset.name.startsWith('conventional-changelog-') &&
    isParserFactory(parserOptions)
  ) {
    parserOptions = await executeParserFactory(parserOptions)
  }

  if (
    isRecord(parserOptions) &&
    isRecord(parserOptions.parserOpts)
  ) {
    const { parserOpts, ...overrides } = parserOptions

    return {
      ...parserPreset,
      parserOpts: {
        ...parserOpts,
        ...overrides
      }
    }
  }

  return {
    ...parserPreset,
    parserOpts: parserOptions
  }
}
