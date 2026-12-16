import { dirname, isAbsolute } from 'node:path'

import { validateConfig } from '@commitlint/config-validator'
import type { UserConfig } from '@commitlint/types'

import { isRecord } from '../guards.js'

import { isUnknownArray } from './guards.js'
import { importModule, resolveModule } from './modules.js'
import { applyParserPreset, loadConfiguredParserPreset } from './parser-preset.js'
import { resolveConfiguration } from './resolve-value.js'

export const normalizeExtendedConfigurationName = (name: string): string => {
  if (/^@[^/]+$/u.test(name)) {
    return `${name}/commitlint-config`
  }

  if (
    name.startsWith('.') ||
    isAbsolute(name) ||
    name.startsWith('@') ||
    name.startsWith('commitlint-config-')
  ) {
    return name
  }

  return `commitlint-config-${name}`
}

export const mergeRecords = (
  base: Record<string, unknown>,
  override: Record<string, unknown>
): Record<string, unknown> => {
  const merged = { ...base }

  for (const [key, value] of Object.entries(override)) {
    const existing = merged[key]

    if (
      key === 'plugins' &&
      isUnknownArray(existing) &&
      isUnknownArray(value)
    ) {
      merged[key] = [...existing, ...value]
    } else if (isRecord(existing) && isRecord(value)) {
      merged[key] = mergeRecords(existing, value)
    } else {
      merged[key] = value
    }
  }

  return merged
}

const mergeConfigurations = (
  base: UserConfig,
  override: UserConfig,
  source: string
): UserConfig => {
  const merged = mergeRecords(base, override)

  validateConfig(source, merged)

  return merged
}

export const normalizeExtends = (
  value: UserConfig['extends']
): string[] => {
  if (Array.isArray(value)) return value

  return typeof value === 'string' ? [value] : []
}

export const resolveConfigurationExtends = async (
  configuration: UserConfig,
  cwd: string,
  pluginDirectories: Map<string, string>,
  ancestors = new Set<string>()
): Promise<UserConfig> => {
  let merged: UserConfig = {}

  for (const name of normalizeExtends(configuration.extends)) {
    const normalized = normalizeExtendedConfigurationName(name)
    const resolved = resolveModule(normalized, cwd)

    if (ancestors.has(resolved)) {
      throw new Error(`Circular Commitlint configuration extends: ${name}`)
    }

    const value = await resolveConfiguration(
      await importModule(normalized, cwd)
    )

    validateConfig(resolved, value)

    const nextAncestors = new Set(ancestors)

    nextAncestors.add(resolved)

    const parserPreset = await loadConfiguredParserPreset(
      value.parserPreset, dirname(resolved)
    )

    const extended = await resolveConfigurationExtends(
      applyParserPreset(value, parserPreset), dirname(resolved), pluginDirectories, nextAncestors
    )

    merged = mergeConfigurations(merged, extended, resolved)
  }

  for (const plugin of configuration.plugins ?? []) {
    if (typeof plugin === 'string') pluginDirectories.set(plugin, cwd)
  }

  return mergeConfigurations(merged, configuration, 'commitlint configuration')
}
