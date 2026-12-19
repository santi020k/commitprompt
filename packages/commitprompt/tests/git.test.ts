import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, test, vi } from 'vitest'

import { createGitClient, getGitCleanup, listStagedFiles } from '../src/git.js'

const temporaryDirectories: string[] = []

const createDirectory = (): string => {
  const directory = mkdtempSync(join(tmpdir(), 'commitprompt-'))

  temporaryDirectories.push(directory)

  return directory
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true })
  }
})

const createRepository = (): string => {
  const directory = createDirectory()

  execFileSync('git', ['init', '--quiet', '--template='], { cwd: directory })
  const hooksPath = join(directory, '.git', 'hooks')

  mkdirSync(hooksPath)
  execFileSync('git', ['config', 'core.hooksPath', hooksPath], { cwd: directory })
  execFileSync('git', ['config', 'commit.gpgSign', 'false'], { cwd: directory })
  execFileSync('git', ['config', 'user.name', 'Commitprompt Tests'], {
    cwd: directory
  })
  execFileSync('git', ['config', 'user.email', 'tests@commitprompt.dev'], {
    cwd: directory
  })

  return directory
}

describe('createGitClient', () => {
  test('detects staged changes', () => {
    const directory = createRepository()
    const git = createGitClient(directory)

    expect(git.hasStagedChanges()).toBe(false)

    writeFileSync(join(directory, 'example.txt'), 'staged')
    execFileSync('git', ['add', 'example.txt'], { cwd: directory })

    expect(git.hasStagedChanges()).toBe(true)
  })

  test('creates a commit from standard input', () => {
    const directory = createRepository()
    const git = createGitClient(directory)

    writeFileSync(join(directory, 'example.txt'), 'committed')
    execFileSync('git', ['add', 'example.txt'], { cwd: directory })

    git.commit('feat: test commit creation')

    expect(execFileSync('git', ['log', '-1', '--pretty=%s'], { cwd: directory, encoding: 'utf8' }).trim()).toBe(
      'feat: test commit creation'
    )
  })

  test('reports commit failures', () => {
    const directory = createRepository()

    expect(() => {
      createGitClient(directory).commit('chore: empty')
    }).toThrow('git commit failed')
  })

  test('preserves a leading comment line in the body when commit.cleanup is strip', () => {
    const directory = createRepository()

    execFileSync('git', ['config', 'commit.cleanup', 'strip'], { cwd: directory })
    writeFileSync(join(directory, 'example.txt'), 'committed')
    execFileSync('git', ['add', 'example.txt'], { cwd: directory })

    const message = 'feat: test commit creation\n\n# documented heading\nBody text kept.\n'

    createGitClient(directory).commit(message)

    expect(execFileSync('git', ['log', '-1', '--pretty=%B'], { cwd: directory, encoding: 'utf8' }).trimEnd()).toBe(
      message.trimEnd()
    )
  })

  test('preserves content after a scissors line when commit.cleanup is scissors', () => {
    const directory = createRepository()

    execFileSync('git', ['config', 'commit.cleanup', 'scissors'], { cwd: directory })
    writeFileSync(join(directory, 'example.txt'), 'committed')
    execFileSync('git', ['add', 'example.txt'], { cwd: directory })

    const message =
      'feat: test commit creation\n\nKept body.\n' +
      '# ------------------------ >8 ------------------------\n' +
      'Kept after scissors.\n'

    createGitClient(directory).commit(message)

    expect(execFileSync('git', ['log', '-1', '--pretty=%B'], { cwd: directory, encoding: 'utf8' }).trimEnd()).toBe(
      message.trimEnd()
    )
  })

  test('commits an ordinary message and body unmodified without cleanup configuration', () => {
    const directory = createRepository()

    writeFileSync(join(directory, 'example.txt'), 'committed')
    execFileSync('git', ['add', 'example.txt'], { cwd: directory })

    const message = 'fix: test ordinary commit\n\nOrdinary body line.\n'

    createGitClient(directory).commit(message)

    expect(execFileSync('git', ['log', '-1', '--pretty=%B'], { cwd: directory, encoding: 'utf8' }).trimEnd()).toBe(
      message.trimEnd()
    )
  })

  test('still runs the commit-msg hook and surfaces its rejection', () => {
    const directory = createRepository()

    writeFileSync(join(directory, '.git', 'hooks', 'commit-msg'), '#!/bin/sh\nexit 1\n')
    chmodSync(join(directory, '.git', 'hooks', 'commit-msg'), 0o755)
    writeFileSync(join(directory, 'example.txt'), 'committed')
    execFileSync('git', ['add', 'example.txt'], { cwd: directory })

    expect(() => {
      createGitClient(directory).commit('feat: rejected by hook')
    }).toThrow('git commit failed')

    expect(() => execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { cwd: directory, encoding: 'utf8' })).toThrow()
  })

  test('distinguishes Git failures from an empty index', () => {
    const directory = createDirectory()

    expect(() => createGitClient(directory).hasStagedChanges()).toThrow('git diff --cached failed')
  })

  test('tells hooks that Git keeps the whole message', () => {
    const directory = createRepository()
    const hookPath = join(directory, '.git', 'hooks', 'commit-msg')

    execFileSync('git', ['config', 'commit.cleanup', 'strip'], { cwd: directory })
    execFileSync('git', ['config', 'core.hooksPath', '.git/hooks'], { cwd: directory })
    mkdirSync(join(directory, '.git', 'hooks'), { recursive: true })
    writeFileSync(hookPath, '#!/bin/sh\ngit config --get commit.cleanup > .git/cleanup\n')
    chmodSync(hookPath, 0o755)
    writeFileSync(join(directory, 'example.txt'), 'committed')
    execFileSync('git', ['add', 'example.txt'], { cwd: directory })

    createGitClient(directory).commit('feat: add a thing\n\n#12 explains why')

    expect(readFileSync(join(directory, '.git', 'cleanup'), 'utf8').trim()).toBe('verbatim')
  })
})

describe('getGitCleanup', () => {
  test.each([
    [[], '#'],
    [[['core.commentChar', ';']], ';'],
    [
      [
        ['core.commentChar', ';'],
        ['core.commentString', '//']
      ],
      '//'
    ],
    [[['core.commentString', '// ']], '// '],
    [[['core.commentChar', 'auto']], '#']
  ])('reads %j as %j', (settings, expected) => {
    const directory = createRepository()

    // A local value hides any setting from the developer's own Git configuration.
    execFileSync('git', ['config', 'core.commentChar', 'auto'], { cwd: directory })

    for (const [name = '', value = ''] of settings) {
      execFileSync('git', ['config', name, value], { cwd: directory })
    }

    expect(getGitCleanup(directory).commentString).toBe(expected)
  })

  test('falls back to the Git default when the directory is missing', () => {
    expect(getGitCleanup(join(createDirectory(), 'missing')).commentString).toBe('#')
  })
})

describe('getGitCleanup context', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test.each([
    ['vim', false],
    [':', true]
  ])('reads the cleanup mode and whether %s skips the editor', (editor, editorSkipped) => {
    const directory = createRepository()

    execFileSync('git', ['config', 'commit.cleanup', 'whitespace'], { cwd: directory })
    vi.stubEnv('GIT_EDITOR', editor)

    expect(getGitCleanup(directory)).toMatchObject({ editorSkipped, mode: 'whitespace' })
  })

  test('reads the status heading', () => {
    const directory = createRepository()

    execFileSync('git', ['symbolic-ref', 'HEAD', 'refs/heads/notes'], { cwd: directory })
    vi.stubEnv('LC_ALL', 'C')

    expect(getGitCleanup(directory).getStatusHeading()).toBe('On branch notes')
  })

  test('uses the Git defaults when the directory is missing', () => {
    const cleanup = getGitCleanup(join(createDirectory(), 'missing'))

    expect(cleanup.mode).toBe('')
    expect(cleanup.getStatusHeading()).toBeUndefined()
  })
})

describe('listStagedFiles', () => {
  test('lists staged paths relative to the repository root', () => {
    const directory = createRepository()

    mkdirSync(join(directory, 'nested dir'))
    writeFileSync(join(directory, 'nested dir', 'é.txt'), 'staged')
    writeFileSync(join(directory, 'unstaged.txt'), 'unstaged')
    execFileSync('git', ['add', 'nested dir'], { cwd: directory })

    const staged = listStagedFiles(join(directory, 'nested dir'))

    expect(staged?.paths).toEqual(['nested dir/é.txt'])
    expect(staged?.root).toBe(
      execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: directory, encoding: 'utf8' }).trim()
    )
  })

  test('lists every staged path from a subdirectory when diff.relative is set', () => {
    const directory = createRepository()

    mkdirSync(join(directory, 'packages', 'core'), { recursive: true })
    writeFileSync(join(directory, 'packages', 'core', 'index.ts'), 'export {}')
    writeFileSync(join(directory, 'root.txt'), 'root')
    execFileSync('git', ['add', '.'], { cwd: directory })
    execFileSync('git', ['config', 'diff.relative', 'true'], { cwd: directory })

    expect(listStagedFiles(join(directory, 'packages', 'core'))?.paths).toEqual(['packages/core/index.ts', 'root.txt'])
  })

  test('returns undefined outside a repository', () => {
    expect(listStagedFiles(createDirectory())).toBeUndefined()
  })
})
