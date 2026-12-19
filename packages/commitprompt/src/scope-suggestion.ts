import { join } from 'node:path'

import { fileExists, readOptionalFile } from './files.js'
import { listStagedFiles } from './git.js'
import { matchesWorkspacePatterns, readWorkspacePatterns } from './project/workspace.js'
import type { MessageValidator } from './types.js'

export interface ScopeSuggestionInput {
  /** Staged paths relative to the repository root, with `/` separators. */
  paths: readonly string[]
  /** Configured `scope-enum` values; empty when the scope is free-form. */
  scopes: readonly string[]
  /** Workspace package directories, relative to the repository root with `/` separators. */
  packageDirectories?: ReadonlySet<string>
}

/** The directories that contain a path, from the outermost to its parent. */
const getParentDirectories = (path: string): string[] => {
  const segments = path
    .split('/')
    .filter(segment => segment.length > 0)
    .slice(0, -1)

  return segments.map((_segment, index) => segments.slice(0, index + 1).join('/'))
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
const findWorkspaceScope = (path: string, packageDirectories: ReadonlySet<string>): string | undefined => {
  const directory = getParentDirectories(path).find(candidate => packageDirectories.has(candidate))

  return directory?.split('/').at(-1)
}

/**
 * Finds the workspace packages that contain the paths: directories that match
 * the patterns, like `components/**`, and hold a `package.json`.
 */
const findPackageDirectories = async (
  root: string,
  paths: readonly string[],
  patterns: readonly string[]
): Promise<Set<string>> => {
  const candidates = new Set(
    paths.flatMap(getParentDirectories).filter(directory => matchesWorkspacePatterns(directory, patterns))
  )

  const packages = await Promise.all(
    [...candidates].map(async directory => ((await fileExists(join(root, directory, 'package.json'))) ? directory : ''))
  )

  return new Set(packages.filter(directory => directory.length > 0))
}

/**
 * Suggests a scope when every staged path that names one names the same one.
 * Configured scopes are matched against path segments; without them, the
 * workspace package directory is used. Paths that name no scope, such as
 * lockfiles and changesets, do not count against a suggestion.
 */
export const suggestScope = ({
  paths,
  scopes,
  packageDirectories = new Set()
}: ScopeSuggestionInput): string | undefined => {
  const candidates = new Set<string>()

  for (const path of paths) {
    const candidate =
      scopes.length > 0 ? findConfiguredScope(path, scopes) : findWorkspaceScope(path, packageDirectories)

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

    if (workspacePatterns === undefined) return undefined

    const packageDirectories = await findPackageDirectories(staged.root, staged.paths, workspacePatterns)

    return suggestScope({ packageDirectories, paths: staged.paths, scopes })
  } catch {
    return undefined
  }
}

/**
 * Keeps a suggestion only when the repository's scope rules accept it, such as
 * `scope-empty` or `scope-case`, so pressing Enter never picks a rejected scope.
 */
export const acceptSuggestedScope = async (
  validator: MessageValidator,
  type: string | undefined,
  scope: string | undefined
): Promise<string | undefined> => {
  if (type === undefined || scope === undefined) return undefined

  try {
    const { errors } = await validator.validate(`${type}(${scope}): check the suggested scope`)

    return errors.some(error => error.startsWith('scope-')) ? undefined : scope
  } catch {
    return undefined
  }
}
