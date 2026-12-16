import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import { findProjectRoot } from '../src/project/root.js'

describe('findProjectRoot', () => {
  let directory: string

  const write = async (path: string, source = '{}\n'): Promise<void> => {
    const target = join(directory, path)

    await mkdir(join(target, '..'), { recursive: true })
    await writeFile(target, source)
  }

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'commitprompt-root-'))
    await mkdir(join(directory, 'packages', 'app', 'src'), { recursive: true })
  })

  afterEach(async () => {
    await rm(directory, { force: true, recursive: true })
  })

  test('finds the nearest package from a source directory', async () => {
    await mkdir(join(directory, '.git'))
    await write('package.json')
    await write('packages/app/package.json')

    await expect(findProjectRoot(join(directory, 'packages/app/src')))
      .resolves.toBe(join(directory, 'packages/app'))
  })

  test.each([
    ['pnpm-workspace.yaml', 'packages: [packages/*]\n', '{}\n'],
    ['unrelated.txt', '', '{"workspaces":["packages/*"]}\n']
  ])('prefers the workspace root declared through %s', async (path, source, manifest) => {
    await writeFile(join(directory, '.git'), '')
    await write('package.json', manifest)
    await write(path, source)
    await write('packages/app/package.json')

    await expect(findProjectRoot(join(directory, 'packages/app')))
      .resolves.toBe(directory)
  })

  test('never searches above the Git repository', async () => {
    await mkdir(join(directory, 'packages/app/.git'))
    await write('package.json')

    await expect(findProjectRoot(join(directory, 'packages/app/src')))
      .rejects.toThrow('No package.json found in')
  })

  test('uses only the given directory outside a Git repository', async () => {
    await write('package.json')

    await expect(findProjectRoot(directory)).resolves.toBe(directory)
    await expect(findProjectRoot(join(directory, 'packages/app')))
      .rejects.toThrow('No package.json found in')
  })
})
