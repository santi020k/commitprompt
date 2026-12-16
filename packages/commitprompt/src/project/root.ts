import { dirname, join, resolve } from 'node:path'

import { fileExists, readOptionalFile } from '../files.js'

import { parseManifest } from './manifest.js'

/**
 * Lists a directory and its ancestors up to the enclosing Git repository.
 * Outside a repository only the directory itself is returned, so setup never
 * adopts an unrelated parent project.
 */
const getCandidateDirectories = async (
  startDirectory: string
): Promise<string[]> => {
  const candidates: string[] = []
  let directory = startDirectory

  for (;;) {
    candidates.push(directory)

    if (await fileExists(join(directory, '.git'))) return candidates

    const parent = dirname(directory)

    if (parent === directory) return [startDirectory]

    directory = parent
  }
}

const isWorkspaceRoot = async (
  directory: string,
  manifestSource: string
): Promise<boolean> => {
  if (await fileExists(join(directory, 'pnpm-workspace.yaml'))) return true

  const manifest = parseManifest(manifestSource, join(directory, 'package.json'))

  return manifest.workspaces !== undefined
}

/**
 * Finds the package that owns repository setup: the enclosing workspace root
 * when there is one, otherwise the nearest package.
 */
export const findProjectRoot = async (cwd: string): Promise<string> => {
  const startDirectory = resolve(cwd)
  let nearestPackage: string | undefined

  for (const directory of await getCandidateDirectories(startDirectory)) {
    const source = await readOptionalFile(join(directory, 'package.json'))

    if (source === undefined) continue

    nearestPackage ??= directory

    if (await isWorkspaceRoot(directory, source)) return directory
  }

  if (nearestPackage === undefined) {
    throw new Error(
      `No package.json found in ${startDirectory} or its parent directories within the Git repository.`
    )
  }

  return nearestPackage
}
