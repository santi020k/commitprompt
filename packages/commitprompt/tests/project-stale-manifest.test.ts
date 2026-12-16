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
