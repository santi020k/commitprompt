import type {
  Plugin,
  PluginRecords,
  UserConfig
} from '@commitlint/types'

import { isRecord } from '../guards.js'

import { importModule } from './modules.js'

export const normalizePluginName = (name: string): string => {
  if (name.startsWith('@')) {
    const [scope, packageName] = name.split('/')

    if (scope === undefined) return name

    if (packageName === undefined || packageName.length === 0) {
      return `${scope}/commitlint-plugin`
    }

    return packageName.startsWith('commitlint-plugin-') ?
      name :
      `${scope}/commitlint-plugin-${packageName}`
  }

  return name.startsWith('commitlint-plugin-') ?
    name :
    `commitlint-plugin-${name}`
}

export const getPluginKey = (name: string): string => {
  const normalized = normalizePluginName(name)

  if (normalized.startsWith('@')) {
    return normalized
      .replace('/commitlint-plugin-', '/')
      .replace('/commitlint-plugin', '')
  }

  return normalized.replace(/^commitlint-plugin-/u, '')
}

const isPlugin = (value: unknown): value is Plugin => isRecord(value) && isRecord(value.rules)

const importPlugin = async (
  name: string,
  cwd: string
): Promise<Plugin> => {
  if (/\s/u.test(name)) {
    throw new Error(`Whitespace found in Commitlint plugin name: ${name}`)
  }

  const normalized = normalizePluginName(name)
  const plugin = await importModule(normalized, cwd)

  if (!isPlugin(plugin)) {
    throw new TypeError(`Commitlint plugin did not export rules: ${normalized}`)
  }

  return plugin
}

export const loadPlugins = async (
  configured: UserConfig['plugins'],
  cwd: string,
  pluginDirectories: ReadonlyMap<string, string>
): Promise<PluginRecords> => {
  const plugins: PluginRecords = {}

  for (const plugin of configured ?? []) {
    if (typeof plugin === 'string') {
      const key = getPluginKey(plugin)

      plugins[key] ??= await importPlugin(
        plugin, pluginDirectories.get(plugin) ?? cwd
      )
    } else {
      plugins.local = plugin
    }
  }

  return plugins
}
