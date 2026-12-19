import { spawnSync } from 'node:child_process'
import process from 'node:process'

import type { GitCleanup } from './edited-message.js'
import type { CreateGitClientOptions, GitClient } from './types.js'

const getFailureMessage = (command: string, stderr: Buffer | string | null | undefined): string => {
  const detail = stderr?.toString().trim()

  return detail ? `${command} failed: ${detail}` : `${command} failed.`
}

const DEFAULT_COMMENT_STRING = '#'

/** Reads the configured prefix of the comment lines that Git adds to messages. */
const getCommentString = (cwd: string): string => {
  const result = spawnSync('git', ['config', '--get-regexp', String.raw`^core\.comment(char|string)$`], {
    cwd,
    encoding: 'utf8'
  })

  if (result.error || result.status !== 0) return DEFAULT_COMMENT_STRING

  // The two settings are aliases, so the last one wins.
  // Only the newline goes: a prefix such as "// " ends with a significant space.
  const value = result.stdout
    .replace(/\n$/u, '')
    .split('\n')
    .at(-1)
    ?.replace(/^\S+ ?/u, '')

  return !value || value === 'auto' ? DEFAULT_COMMENT_STRING : value
}

const getCleanupMode = (cwd: string): string => {
  const result = spawnSync('git', ['config', '--get', 'commit.cleanup'], { cwd, encoding: 'utf8' })

  return result.error ? '' : result.stdout.trim()
}

const getStatusHeading = (cwd: string): string | undefined => {
  const result = spawnSync(
    'git',
    [
      '--no-optional-locks',
      '-c',
      'status.displayCommentPrefix=false',
      'status',
      '--long',
      '--untracked-files=no',
      '--ignore-submodules=all'
    ],
    { cwd, encoding: 'utf8' }
  )

  return result.error || result.status !== 0 ? undefined : result.stdout.split('\n')[0]
}

/** Reads how Git will clean the message file that a hook receives. */
export const getGitCleanup = (cwd: string): GitCleanup => ({
  commentString: getCommentString(cwd),
  editorSkipped: process.env.GIT_EDITOR === ':',
  getStatusHeading: () => getStatusHeading(cwd),
  mode: getCleanupMode(cwd)
})

export interface StagedFiles {
  /** Paths relative to the repository root, with `/` separators. */
  paths: string[]
  /** The repository's top-level directory. */
  root: string
}

/** Lists the staged paths, or undefined when Git cannot report them. */
export const listStagedFiles = (cwd: string): StagedFiles | undefined => {
  const rootResult = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' })

  if (rootResult.error || rootResult.status !== 0) return undefined

  // diff.relative=true would print paths relative to cwd and leave out files outside it.
  const pathsResult = spawnSync(
    'git',
    ['-c', 'diff.relative=false', 'diff', '--cached', '--name-only', '--no-renames', '-z'],
    { cwd, encoding: 'utf8' }
  )

  if (pathsResult.error || pathsResult.status !== 0) return undefined

  return {
    paths: pathsResult.stdout.split('\0').filter(path => path.length > 0),
    root: rootResult.stdout.replace(/\r?\n$/u, '')
  }
}

export const createGitClient = (cwd: string, { silent = false }: CreateGitClientOptions = {}): GitClient => ({
  commit: message => {
    // Hooks can read this setting, unlike the --cleanup option, so they check the same message.
    const result = spawnSync('git', ['-c', 'commit.cleanup=verbatim', 'commit', '--file=-'], {
      cwd,
      encoding: 'utf8',
      input: message,
      stdio: silent ? ['pipe', 'pipe', 'pipe'] : ['pipe', 'inherit', 'inherit']
    })

    if (result.error) throw result.error

    if (result.status !== 0) {
      throw new Error(getFailureMessage('git commit', result.stderr))
    }
  },
  hasStagedChanges: () => {
    const result = spawnSync('git', ['diff', '--cached', '--quiet'], {
      cwd,
      encoding: 'utf8'
    })

    if (result.error) throw result.error

    if (result.status === 0) return false

    if (result.status === 1) return true

    throw new Error(getFailureMessage('git diff --cached', result.stderr))
  }
})
