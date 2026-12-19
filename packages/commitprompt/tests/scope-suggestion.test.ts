import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, describe, expect, test } from 'vitest'

import { readSuggestedScope, suggestScope } from '../src/scope-suggestion.js'

const temporaryDirectories: string[] = []

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { force: true, recursive: true })
  }
})

const createRepository = (files: Record<string, string>): string => {
  const directory = mkdtempSync(join(tmpdir(), 'commitprompt-scope-'))

  temporaryDirectories.push(directory)
  execFileSync('git', ['init', '--quiet', '--template='], { cwd: directory })

  for (const [path, source] of Object.entries(files)) {
    mkdirSync(dirname(join(directory, path)), { recursive: true })
    writeFileSync(join(directory, path), source)
  }

  return directory
}

const stage = (directory: string, ...paths: string[]): void => {
  execFileSync('git', ['add', '--', ...paths], { cwd: directory })
}

describe('suggestScope', () => {
  test('suggests the configured scope named by a path segment', () => {
    expect(suggestScope({ paths: ['apps/docs/src/index.md'], scopes: ['cli', 'docs'] })).toBe('docs')
  })

  test('matches file names without extensions and ignores case', () => {
    expect(suggestScope({ paths: ['src/CLI.test.ts'], scopes: ['cli', 'docs'] })).toBe('cli')
  })

  test('prefers the shallowest matching segment', () => {
    expect(suggestScope({ paths: ['docs/cli/usage.md'], scopes: ['cli', 'docs'] })).toBe('docs')
  })

  test('preserves the configured spelling', () => {
    expect(suggestScope({ paths: ['packages/api/index.ts'], scopes: ['API'] })).toBe('API')
  })

  test('suggests nothing when staged paths name different scopes', () => {
    expect(suggestScope({ paths: ['apps/docs/a.md', 'src/cli.ts'], scopes: ['cli', 'docs'] })).toBeUndefined()
  })

  test('ignores paths that name no scope', () => {
    expect(
      suggestScope({ paths: ['pnpm-lock.yaml', '.changeset/brave-fox.md', 'apps/docs/a.md'], scopes: ['docs'] })
    ).toBe('docs')
  })

  test('suggests nothing when no path names a scope', () => {
    expect(suggestScope({ paths: ['README.md'], scopes: ['cli'] })).toBeUndefined()
  })

  test('uses the workspace package directory without configured scopes', () => {
    expect(
      suggestScope({
        packageDirectories: new Set(['packages/commitprompt']),
        paths: ['packages/commitprompt/src/cli.ts', 'packages/commitprompt/tests/cli.test.ts', 'pnpm-lock.yaml'],
        scopes: []
      })
    ).toBe('commitprompt')
  })

  test('suggests nothing when changes span workspace packages', () => {
    expect(
      suggestScope({
        packageDirectories: new Set(['packages/commitprompt', 'apps/docs']),
        paths: ['packages/commitprompt/src/cli.ts', 'apps/docs/src/index.md'],
        scopes: []
      })
    ).toBeUndefined()
  })

  test('uses the outermost package when packages are nested', () => {
    expect(
      suggestScope({
        packageDirectories: new Set(['packages/ui', 'packages/ui/fixtures/app']),
        paths: ['packages/ui/fixtures/app/index.ts'],
        scopes: []
      })
    ).toBe('ui')
  })

  test('suggests nothing for a free-form scope outside a workspace', () => {
    expect(suggestScope({ paths: ['src/cli.ts'], scopes: [] })).toBeUndefined()
  })
})

describe('readSuggestedScope', () => {
  test('reads staged paths and pnpm workspace patterns', async () => {
    const directory = createRepository({
      'package.json': '{}\n',
      'packages/core/package.json': '{}\n',
      'packages/core/src/index.ts': 'export {}\n',
      'pnpm-workspace.yaml': 'packages:\n  - packages/*\n'
    })

    stage(directory, 'packages/core/src/index.ts')

    await expect(readSuggestedScope(join(directory, 'packages/core'), [])).resolves.toBe('core')
  })

  test('reads package manager workspaces from the root manifest', async () => {
    const directory = createRepository({
      'apps/web/index.ts': 'export {}\n',
      'apps/web/package.json': '{}\n',
      'package.json': '{ "workspaces": ["apps/*"] }\n'
    })

    stage(directory, 'apps/web/index.ts')

    await expect(readSuggestedScope(directory, [])).resolves.toBe('web')
  })

  test('counts only folders with a manifest as packages under a recursive pattern', async () => {
    const directory = createRepository({
      'components/button/index.ts': 'export {}\n',
      'components/button/package.json': '{}\n',
      'components/card/index.ts': 'export {}\n',
      'components/card/package.json': '{}\n',
      'pnpm-workspace.yaml': 'packages:\n  - components/**\n'
    })

    stage(directory, 'components/button/index.ts')

    await expect(readSuggestedScope(directory, [])).resolves.toBe('button')

    stage(directory, 'components/card/index.ts')

    await expect(readSuggestedScope(directory, [])).resolves.toBeUndefined()
  })

  test('respects workspace exclusions', async () => {
    const directory = createRepository({
      'packages/legacy/index.ts': 'export {}\n',
      'packages/legacy/package.json': '{}\n',
      'pnpm-workspace.yaml': 'packages:\n  - packages/*\n  - "!packages/legacy"\n'
    })

    stage(directory, 'packages/legacy/index.ts')

    await expect(readSuggestedScope(directory, [])).resolves.toBeUndefined()
  })

  test('suggests nothing for a matching folder without a manifest', async () => {
    const directory = createRepository({
      'packages/scripts/run.ts': 'export {}\n',
      'pnpm-workspace.yaml': 'packages:\n  - packages/*\n'
    })

    stage(directory, 'packages/scripts/run.ts')

    await expect(readSuggestedScope(directory, [])).resolves.toBeUndefined()
  })

  test('matches configured scopes against staged paths', async () => {
    const directory = createRepository({ 'docs/guide.md': '# Guide\n' })

    stage(directory, 'docs/guide.md')

    await expect(readSuggestedScope(directory, ['cli', 'docs'])).resolves.toBe('docs')
  })

  test('suggests nothing without staged changes', async () => {
    const directory = createRepository({})

    await expect(readSuggestedScope(directory, ['cli'])).resolves.toBeUndefined()
  })

  test('suggests nothing outside a Git repository', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'commitprompt-scope-'))

    temporaryDirectories.push(directory)

    await expect(readSuggestedScope(directory, ['cli'])).resolves.toBeUndefined()
  })

  test('suggests nothing when the workspace configuration is invalid', async () => {
    const directory = createRepository({
      'packages/core/index.ts': 'export {}\n',
      'packages/core/package.json': '{}\n',
      'pnpm-workspace.yaml': 'packages: [\n'
    })

    stage(directory, 'packages/core/index.ts')

    await expect(readSuggestedScope(directory, [])).resolves.toBeUndefined()
  })
})
