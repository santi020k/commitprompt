import { isRecord } from '../guards.js'

export interface PackageManifest {
  config?: {
    commitizen?: unknown
    [key: string]: unknown
  }
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  packageManager?: string
  scripts?: Record<string, string>
  [key: string]: unknown
}

const assertPackageManifest: (value: Record<string, unknown>, path: string) => asserts value is PackageManifest = (
  value,
  path
) => {
  for (const field of ['dependencies', 'devDependencies', 'scripts']) {
    const entry = value[field]

    if (entry === undefined) continue

    if (!isRecord(entry) || Object.values(entry).some(item => typeof item !== 'string')) {
      throw new TypeError(`Invalid package manifest field "${field}": expected an object of strings: ${path}`)
    }
  }

  if (value.packageManager !== undefined && typeof value.packageManager !== 'string') {
    throw new TypeError(`Invalid package manifest field "packageManager": expected a string: ${path}`)
  }

  if (value.config !== undefined && !isRecord(value.config)) {
    throw new TypeError(`Invalid package manifest field "config": expected an object: ${path}`)
  }
}

const parseJson = (source: string, path: string): unknown => {
  try {
    const value: unknown = JSON.parse(source)

    return value
  } catch (error) {
    throw new Error(`Cannot update invalid package manifest: ${path}`, { cause: error })
  }
}

/** Parses a package manifest without checking the fields that setup changes. */
export const parseManifestObject = (source: string, path: string): Record<string, unknown> => {
  const value = parseJson(source, path)

  if (!isRecord(value)) {
    throw new TypeError(`Package manifest must contain an object: ${path}`)
  }

  return value
}

export const parseManifest = (source: string, path: string): PackageManifest => {
  const value = parseManifestObject(source, path)

  assertPackageManifest(value, path)

  return value
}

const getIndent = (source: string): string => {
  const match = /^[\t ]+(?=")/m.exec(source)

  return match?.[0] ?? '  '
}

const formatManifest = (manifest: PackageManifest, originalSource: string): string => {
  const newline = originalSource.includes('\r\n') ? '\r\n' : '\n'

  const formatted = JSON.stringify(manifest, undefined, getIndent(originalSource)).replaceAll('\n', newline)

  return originalSource.endsWith('\n') ? `${formatted}${newline}` : formatted
}

export const getUpdatedManifestSource = (
  manifest: PackageManifest,
  originalSource: string,
  changed: boolean
): string => (changed ? formatManifest(manifest, originalSource) : originalSource)

export const setDependency = (manifest: PackageManifest, name: string, version: string): boolean => {
  const developmentVersion = manifest.devDependencies?.[name]

  if (developmentVersion !== undefined) return false

  const existingVersion = manifest.dependencies?.[name]

  manifest.devDependencies = {
    ...manifest.devDependencies,
    [name]: existingVersion ?? version
  }

  if (manifest.dependencies !== undefined && existingVersion !== undefined) {
    const { [name]: _removed, ...dependencies } = manifest.dependencies

    manifest.dependencies = dependencies
  }

  return true
}

export const setScript = (manifest: PackageManifest, name: string, command: string): boolean => {
  if (manifest.scripts?.[name] === command) return false

  manifest.scripts = {
    ...manifest.scripts,
    [name]: command
  }

  return true
}

const isObsoleteDependency = (name: string): boolean =>
  name === 'commitizen' || name === 'czg' || name.startsWith('cz-') || name.startsWith('@commitlint/prompt')

const isObsoleteScript = (command: string): boolean =>
  command.includes('commitizen') || command.includes('git-cz') || /(^|\s)czg(\s|$)/u.test(command)

export const findObsoleteConfiguration = (manifest: PackageManifest): string[] => {
  const dependencies = {
    ...manifest.dependencies,
    ...manifest.devDependencies
  }

  const obsolete: string[] = []

  for (const name of Object.keys(dependencies)) {
    if (isObsoleteDependency(name)) obsolete.push(`dependency:${name}`)
  }

  if (manifest.config?.commitizen !== undefined) {
    obsolete.push('package.json:config.commitizen')
  }

  for (const [name, command] of Object.entries(manifest.scripts ?? {})) {
    if (isObsoleteScript(command)) {
      obsolete.push(`package.json:scripts.${name}`)
    }
  }

  return obsolete.sort()
}
