import { join, posix, relative, sep } from 'node:path'

import { parse } from 'yaml'

import { readOptionalFile } from '../files.js'
import { isRecord } from '../guards.js'

import { parseManifestObject } from './manifest.js'

const toPatterns = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter(pattern => typeof pattern === 'string') : []

const parsePnpmWorkspace = (source: string, path: string): unknown => {
  try {
    const value: unknown = parse(source)

    return value
  } catch (error) {
    throw new Error(`Cannot read invalid pnpm workspace configuration: ${path}`, { cause: error })
  }
}

/**
 * Reads the package patterns that a workspace root declares, or undefined when
 * the directory is not a workspace root. Like pnpm, a workspace file without
 * patterns includes only its root.
 */
export const readWorkspacePatterns = async (
  directory: string,
  manifestSource: string
): Promise<string[] | undefined> => {
  const pnpmPath = join(directory, 'pnpm-workspace.yaml')
  const pnpmSource = await readOptionalFile(pnpmPath)

  if (pnpmSource !== undefined) {
    const workspace = parsePnpmWorkspace(pnpmSource, pnpmPath)

    return toPatterns(isRecord(workspace) ? workspace.packages : undefined)
  }

  const { workspaces } = parseManifestObject(manifestSource, join(directory, 'package.json'))

  if (workspaces === undefined) return undefined

  return toPatterns(isRecord(workspaces) ? workspaces.packages : workspaces)
}

/**
 * Checks whether a directory, given relative to the workspace root with `/`
 * separators, matches the patterns and none of the `!` exclusions.
 */
export const matchesWorkspacePatterns = (relativeDirectory: string, patterns: readonly string[]): boolean => {
  const manifestPath = posix.join(relativeDirectory, 'package.json')
  const matches = (pattern: string): boolean => posix.matchesGlob(manifestPath, posix.join(pattern, 'package.json'))
  const isExcluded = patterns.some(pattern => pattern.startsWith('!') && matches(pattern.slice(1)))

  return !isExcluded && patterns.some(pattern => !pattern.startsWith('!') && matches(pattern))
}

/** Checks whether a package matches the patterns and none of the `!` exclusions. */
export const isWorkspaceMember = (root: string, packageDirectory: string, patterns: readonly string[]): boolean =>
  matchesWorkspacePatterns(posix.join(...relative(root, packageDirectory).split(sep)), patterns)
