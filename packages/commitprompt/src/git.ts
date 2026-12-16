import { spawnSync } from 'node:child_process'
import process from 'node:process'

import type { CommentCleanup } from './edited-message.js'
import type { CreateGitClientOptions, GitClient } from './types.js'

const getFailureMessage = (command: string, stderr: Buffer | string | null | undefined): string => {
  const detail = stderr?.toString().trim()

  return detail ? `${command} failed: ${detail}` : `${command} failed.`
}

const DEFAULT_COMMENT_STRING = '#'

/** Reads the configured prefix of the comment lines that Git adds to messages. */
export const getCommentString = (cwd: string): string => {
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

const COMMENT_CLEANUP: Readonly<Partial<Record<string, CommentCleanup>>> = {
  scissors: 'none',
  strip: 'all',
  verbatim: 'none',
  whitespace: 'none'
}

/**
 * Finds the notes that Git writes for an editor. They repeat the heading of
 * `git status`, such as "On branch main", in the language Git uses.
 */
const hasGitNotes = (cwd: string, message: string, commentString: string): boolean => {
  const lines = message.split(/\r?\n/u)

  // Every version of the notes has a bare prefix line, so most messages skip the status.
  if (!lines.includes(commentString)) return false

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

  if (result.error || result.status !== 0) return false

  const [heading = ''] = result.stdout.split('\n')

  return heading !== '' && lines.includes(`${commentString} ${heading}`)
}

/** Finds whether Git will drop comment lines from the message that a hook receives. */
export const getCommentCleanup = (cwd: string, message: string, commentString: string): CommentCleanup => {
  const result = spawnSync('git', ['config', '--get', 'commit.cleanup'], {
    cwd,
    encoding: 'utf8'
  })

  const configured = result.error ? undefined : COMMENT_CLEANUP[result.stdout.trim()]

  if (configured !== undefined) return configured

  // Git sets this editor for hooks when none opens, and then keeps comments. A
  // caller can set it as well, and then the message contains Git's own notes.
  return process.env.GIT_EDITOR !== ':' || hasGitNotes(cwd, message, commentString) ? 'all' : 'none'
}

export const createGitClient = (cwd: string, { silent = false }: CreateGitClientOptions = {}): GitClient => ({
  commit: message => {
    const result = spawnSync('git', ['commit', '--cleanup=verbatim', '--file=-'], {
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
