import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { expect, test, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ afterCatalog: vi.fn(), getVersion: vi.fn() }))

vi.mock('../src/package-metadata.js', () => ({ getInstalledPackageVersion: mocks.getVersion }))

vi.mock('../src/project/pnpm-catalog.js', async importOriginal => {
  const original = await importOriginal<typeof import('../src/project/pnpm-catalog.js')>()

  return {
    ...original,
    configurePnpmCatalog: async (...options: Parameters<typeof original.configurePnpmCatalog>) => {
      const configuration = await original.configurePnpmCatalog(...options)

      await mocks.afterCatalog()

      return configuration
    }
  }
})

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

test('does not replace a catalog entry that another setup run added', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'commitprompt-catalog-'))
  const manifestPath = join(directory, 'package.json')
  const workspacePath = join(directory, 'pnpm-workspace.yaml')
  const manifest = '{"packageManager":"pnpm@10.0.0","devDependencies":{"@santi020k/commitprompt":"catalog:"}}\n'
  const run = async (packageVersion: string) =>
    await setupProject({ actions: ['dependency', 'agents-instructions'], cwd: directory, packageVersion })

  try {
    await writeFile(manifestPath, manifest)
    await writeFile(workspacePath, 'catalog:\n  typescript: ^6.0.0\n')

    // The other run finishes after this one has read the catalog.
    mocks.afterCatalog.mockImplementationOnce(async () => {
      await run('2.0.0')
    })

    await expect(run('1.0.0')).rejects.toThrow(`${workspacePath} changed during setup. Run setup again.`)
    await expect(readFile(workspacePath, 'utf8')).resolves.toContain('^2.0.0')
    await expect(readFile(workspacePath, 'utf8')).resolves.not.toContain('^1.0.0')
    await expect(readFile(manifestPath, 'utf8')).resolves.toBe(manifest)
  } finally {
    await rm(directory, { force: true, recursive: true })
  }
})

test('does not reference a catalog entry that was removed during setup', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'commitprompt-removed-'))
  const manifestPath = join(directory, 'package.json')
  const workspacePath = join(directory, 'pnpm-workspace.yaml')
  const manifest = '{"packageManager":"pnpm@10.0.0"}\n'

  try {
    await writeFile(manifestPath, manifest)
    await writeFile(workspacePath, "catalog:\n  '@santi020k/commitprompt': ^2.0.0\n")

    mocks.afterCatalog.mockImplementationOnce(async () => {
      await writeFile(workspacePath, 'catalog: {}\n')
    })

    await expect(setupProject({ actions: ['dependency'], cwd: directory, packageVersion: '2.0.0' })).rejects.toThrow(
      `${workspacePath} changed during setup. Run setup again.`
    )
    await expect(readFile(manifestPath, 'utf8')).resolves.toBe(manifest)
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
    await writeFile(lockPath, '4242\n')

    await expect(setupProject(options)).rejects.toThrow('Another setup (process 4242) is writing this project.')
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
