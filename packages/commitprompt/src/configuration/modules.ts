import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { isRecord } from '../guards.js'

import { getPackageParts, resolvePackageEntry } from './package-exports.js'

export const unwrapDefault = (value: unknown): unknown =>
  isRecord(value) && 'default' in value ? value.default : value

export const resolveEsmPackage = (specifier: string, cwd: string): string | undefined => {
  if (specifier.startsWith('.') || isAbsolute(specifier)) {
    return undefined
  }

  const { name, subpath } = getPackageParts(specifier)
  let directory = cwd

  for (;;) {
    const packageDirectory = join(directory, 'node_modules', name)
    const manifestPath = join(packageDirectory, 'package.json')

    if (existsSync(manifestPath)) {
      return resolvePackageEntry(manifestPath, packageDirectory, subpath)
    }

    const parent = dirname(directory)

    if (parent === directory) return undefined

    directory = parent
  }
}

const resolveImport = (specifier: string, parent: string): string | undefined => {
  try {
    const resolved = import.meta.resolve(specifier, pathToFileURL(parent).href)

    return resolved.startsWith('file:') ? fileURLToPath(resolved) : resolved
  } catch {
    return undefined
  }
}

export const resolveModule = (specifier: string, cwd: string): string => {
  const parent = join(cwd, 'package.json')
  const localRequire = createRequire(parent)

  try {
    return localRequire.resolve(specifier)
  } catch (requireError) {
    const esmPackage = resolveEsmPackage(specifier, cwd)

    if (esmPackage !== undefined) return esmPackage

    const imported = resolveImport(specifier, parent)

    if (imported !== undefined) return imported

    throw requireError
  }
}

export const importModule = async (specifier: string, cwd: string): Promise<unknown> => {
  const resolved = resolveModule(specifier, cwd)

  const imported: unknown = await import(isAbsolute(resolved) ? pathToFileURL(resolved).href : resolved)

  return unwrapDefault(imported)
}
