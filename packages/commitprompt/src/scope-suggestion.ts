import { join } from 'node:path'

import { readOptionalFile } from './files.js'
import { listStagedFiles } from './git.js'
import { matchesWorkspacePatterns, readWorkspacePatterns } from './project/workspace.js'

export interface ScopeSuggestionInput {
  /** Staged paths relative to the repository root, with `/` separators. */
  paths: readonly string[]
  /** Configured `scope-enum` values; empty when the scope is free-form. */
  scopes: readonly string[]
  /** Package patterns of a workspace at the repository root. */
  workspacePatterns?: readonly string[]
}

/** Names a path segment can match: directories as written, files without extensions. */
const getSegmentNames = (path: string): string[] => {
  const segments = path.split('/').filter(segment => segment.length > 0)
  const fileName = segments.pop()

  if (fileName === undefined) return segments

  const dotIndex = fileName.indexOf('.', 1)

  return [...segments, dotIndex === -1 ? fileName : fileName.slice(0, dotIndex)]
}

/** Finds the configured scope named by the shallowest matching path segment. */
const findConfiguredScope = (path: string, scopes: readonly string[]): string | undefined => {
  for (const segment of getSegmentNames(path)) {
    const scope = scopes.find(candidate => candidate.toLowerCase() === segment.toLowerCase())

    if (scope !== undefined) return scope
  }

  return undefined
}

/** Finds the directory name of the outermost workspace package that contains the path. */
const findWorkspaceScope = (path: string, patterns: readonly string[]): string | undefined => {
  const directories = path
    .split('/')
    .filter(segment => segment.length > 0)
    .slice(0, -1)

  for (let depth = 1; depth <= directories.length; depth++) {
    if (matchesWorkspacePatterns(directories.slice(0, depth).join('/'), patterns)) return directories[depth - 1]
  }

  return undefined
}

/**
 * Suggests a scope when every staged path that names one names the same one.
 * Configured scopes are matched against path segments; without them, the
 * workspace package directory is used. Paths that name no scope, such as
 * lockfiles and changesets, do not count against a suggestion.
 */
export const suggestScope = ({ paths, scopes, workspacePatterns = [] }: ScopeSuggestionInput): string | undefined => {
  const candidates = new Set<string>()

  for (const path of paths) {
    const candidate =
      scopes.length > 0 ? findConfiguredScope(path, scopes) : findWorkspaceScope(path, workspacePatterns)

    if (candidate !== undefined) candidates.add(candidate)
  }

  return candidates.size === 1 ? [...candidates][0] : undefined
}

/**
 * Reads the staged files and suggests a scope for them. A suggestion is only a
 * default answer, so any failure to read the repository yields none.
 */
export const readSuggestedScope = async (cwd: string, scopes: readonly string[]): Promise<string | undefined> => {
  try {
    const staged = listStagedFiles(cwd)

    if (staged === undefined || staged.paths.length === 0) return undefined

    if (scopes.length > 0) return suggestScope({ paths: staged.paths, scopes })

    // A pnpm workspace file is enough on its own, so a missing manifest reads as empty.
    const manifestSource = (await readOptionalFile(join(staged.root, 'package.json'))) ?? '{}'
    const workspacePatterns = await readWorkspacePatterns(staged.root, manifestSource)

    return suggestScope({ paths: staged.paths, scopes, workspacePatterns })
  } catch {
    return undefined
  }
}
