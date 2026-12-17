import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const packageManifestUrl = new URL('../packages/commitprompt/package.json', import.meta.url)
const { parse } = createRequire(packageManifestUrl)('yaml')
const manifest = JSON.parse(readFileSync(packageManifestUrl, 'utf8'))
const { catalog } = parse(readFileSync(new URL('../pnpm-workspace.yaml', import.meta.url), 'utf8'))

// The engine is bundled at build time, but consumers install the preset. A range
// would let them resolve a preset with rules that the bundled engine lacks.
test('Commitlint preset and bundled engine share one exact version', () => {
  const preset = catalog['@commitlint/config-conventional']
  const engine = catalog['@commitlint/lint']

  assert.match(preset, /^\d+\.\d+\.\d+$/u)

  assert.equal(engine, preset)

  assert.equal(manifest.dependencies['@commitlint/config-conventional'], 'catalog:')

  assert.equal(manifest.devDependencies['@commitlint/lint'], 'catalog:')
})
