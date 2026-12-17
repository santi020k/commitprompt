import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ getVersion: vi.fn() }))

vi.mock('../src/package-metadata.js', () => ({ getInstalledPackageVersion: mocks.getVersion }))

const { setupProject } = await import('../src/project.js')

test('does not overwrite a manifest that another setup run changed', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'commitprompt-stale-'))
  const manifestPath = join(directory, 'package.json')
  const otherRun = '{"scripts":{"prepare":"husky"}}\n'

  try {
    await writeFile(manifestPath, '{}\n')

    mocks.getVersion.mockImplementation(async () => {
      await writeFile(manifestPath, otherRun)

      return '1.2.3'
    })

    await expect(setupProject({ actions: ['commit-script'], cwd: directory })).rejects.toThrow(
      'changed during setup. Run setup again.'
    )
    await expect(readFile(manifestPath, 'utf8')).resolves.toBe(otherRun)
  } finally {
    await rm(directory, { force: true, recursive: true })
  }
})

test('fails without writing while another setup run holds the lock', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'commitprompt-lock-'))
  const manifestPath = join(directory, 'package.json')
  const lockPath = join(directory, '.commitprompt-setup.lock')
  const options = { actions: ['commit-script' as const], cwd: directory, packageVersion: '1.2.3' }

  try {
    await writeFile(manifestPath, '{}\n')
    await writeFile(lockPath, '')

    await expect(setupProject(options)).rejects.toThrow('Another setup is writing this project.')
    await expect(readFile(manifestPath, 'utf8')).resolves.toBe('{}\n')
    await expect(setupProject({ ...options, check: true })).resolves.toMatchObject({ drift: true })

    await rm(lockPath)
    await setupProject(options)

    await expect(readFile(manifestPath, 'utf8')).resolves.toContain('"commit": "commitprompt"')
    await expect(readFile(lockPath, 'utf8')).rejects.toThrow('ENOENT')
  } finally {
    await rm(directory, { force: true, recursive: true })
  }
})

test('never loses a change when concurrent runs both succeed', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'commitprompt-concurrent-'))
  const manifestPath = join(directory, 'package.json')

  try {
    await writeFile(manifestPath, '{}\n')

    const run = async (action: 'commit-script' | 'dependency') =>
      await setupProject({ actions: [action], cwd: directory, packageVersion: '1.2.3' })

    const [script, dependency] = await Promise.allSettled([run('commit-script'), run('dependency')])
    const source = await readFile(manifestPath, 'utf8')

    expect(source.includes('"commit"')).toBe(script.status === 'fulfilled')
    expect(source.includes('devDependencies')).toBe(dependency.status === 'fulfilled')
  } finally {
    await rm(directory, { force: true, recursive: true })
  }
})
