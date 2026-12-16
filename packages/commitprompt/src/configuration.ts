import { dirname } from 'node:path'

import executeRule from '@commitlint/execute-rule'
import type {
  ParserPreset,
  QualifiedConfig,
  QualifiedRules,
  UserConfig
} from '@commitlint/types'

import { normalizeExtends, resolveConfigurationExtends } from './configuration/extends.js'
import { resolveModule } from './configuration/modules.js'
import {
  applyParserPreset,
  loadConfiguredParserPreset,
  loadParserOptions
} from './configuration/parser-preset.js'
import { loadPlugins } from './configuration/plugins.js'
import { loadRepositoryConfiguration } from './configuration/repository.js'

const DEFAULT_FORMATTER = '@commitlint/format'

const DEFAULT_HELP_URL =
  'https://github.com/conventional-changelog/commitlint/#what-is-commitlint'

const executeRules = async (
  configured: UserConfig['rules']
): Promise<QualifiedRules> => {
  const executed = await Promise.all(
    Object.entries(configured ?? {}).map(entry => executeRule(entry))
  )

  const rules: QualifiedRules = {}

  for (const rule of executed) {
    if (rule === null) continue

    const [name, configuration] = rule

    rules[name] = configuration
  }

  return rules
}

/** Loads the parser of a configuration package that ships with Commitprompt. */
export const loadBundledParserPreset = async (
  packageName: string,
  parserPreset: UserConfig['parserPreset']
): Promise<ParserPreset | undefined> => {
  const packageEntry = resolveModule(
    packageName, import.meta.dirname
  )

  return await loadParserOptions(
    await loadConfiguredParserPreset(parserPreset, dirname(packageEntry))
  )
}

export const loadCommitlintConfiguration = async (
  cwd: string
): Promise<QualifiedConfig> => {
  const loaded = await loadRepositoryConfiguration(cwd)

  const baseDirectory = loaded.filepath === undefined ?
    cwd :
    dirname(loaded.filepath)

  const parserPreset = await loadConfiguredParserPreset(
    loaded.config.parserPreset, baseDirectory
  )

  const pluginDirectories = new Map<string, string>()

  const extended = await resolveConfigurationExtends(
    applyParserPreset({
      extends: [],
      plugins: [],
      rules: {},
      ...loaded.config
    }, parserPreset), baseDirectory, pluginDirectories
  )

  return {
    defaultIgnores: extended.defaultIgnores,
    extends: normalizeExtends(extended.extends),
    formatter: extended.formatter ?? DEFAULT_FORMATTER,
    helpUrl: extended.helpUrl ?? DEFAULT_HELP_URL,
    ignores: extended.ignores,
    parserPreset: await loadParserOptions(extended.parserPreset),
    plugins: await loadPlugins(
      extended.plugins, baseDirectory, pluginDirectories
    ),
    prompt: extended.prompt ?? {},
    rules: await executeRules(extended.rules)
  }
}
