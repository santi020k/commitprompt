import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

import { validateConfig } from '@commitlint/config-validator'
import type { UserConfig } from '@commitlint/types'
import type { Loader } from 'cosmiconfig'
import {
  cosmiconfig,
  defaultLoaders
} from 'cosmiconfig'

import { unwrapDefault } from './modules.js'
import { resolveConfiguration } from './resolve-value.js'

const CONFIGURATION_NAME = 'commitlint'
const require = createRequire(import.meta.url)

const SEARCH_PLACES = [
  'package.json',
  'package.yaml',
  '.commitlintrc',
  '.commitlintrc.json',
  '.commitlintrc.yaml',
  '.commitlintrc.yml',
  '.commitlintrc.js',
  '.commitlintrc.cjs',
  '.commitlintrc.mjs',
  'commitlint.config.js',
  'commitlint.config.cjs',
  'commitlint.config.mjs',
  '.commitlintrc.ts',
  '.commitlintrc.cts',
  '.commitlintrc.mts',
  'commitlint.config.ts',
  'commitlint.config.cts',
  'commitlint.config.mts'
] as const

interface LoadedRepositoryConfiguration {
  config: UserConfig
  filepath?: string
}

const loadTypeScript: Loader = async path => {
  const imported: unknown = await import(pathToFileURL(path).href)

  return unwrapDefault(imported)
}

const loadCommonJsTypeScript: Loader = async path => {
  const imported: unknown = require(path)

  return await imported
}

export const loadRepositoryConfiguration = async (
  cwd: string
): Promise<LoadedRepositoryConfiguration> => {
  const explorer = cosmiconfig(CONFIGURATION_NAME, {
    loaders: {
      '.cjs': defaultLoaders['.cjs'],
      '.cts': loadCommonJsTypeScript,
      '.js': defaultLoaders['.js'],
      '.mts': loadTypeScript,
      '.ts': loadTypeScript
    },
    searchPlaces: [...SEARCH_PLACES],
    searchStrategy: 'global'
  })

  const result = await explorer.search(cwd)

  if (result === null) return { config: {} }

  const config = await resolveConfiguration(result.config)

  validateConfig(result.filepath, config)

  return {
    config,
    filepath: result.filepath
  }
}
