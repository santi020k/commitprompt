import { join } from 'node:path'

import { isAlias, isMap, isScalar, type Pair, parseDocument, type Scalar, type YAMLMap } from 'yaml'

import { readOptionalFile } from '../files.js'

import { PACKAGE_NAME } from './constants.js'
import type { PackageManifest } from './manifest.js'
import type { PackageManager, PendingFile, PlannedInput } from './types.js'

export interface PnpmCatalogConfiguration {
  file?: PendingFile
  /** The workspace file that decided the specifier, even when it stays unchanged. */
  input?: PlannedInput
  specifier: string
}

const shouldConfigurePnpmCatalog = (manifest: PackageManifest, packageManager: PackageManager): boolean => {
  const existingSpecifier = manifest.devDependencies?.[PACKAGE_NAME] ?? manifest.dependencies?.[PACKAGE_NAME]

  return packageManager === 'pnpm' && (existingSpecifier === undefined || existingSpecifier === 'catalog:')
}

const insertCatalogEntry = (
  source: string,
  range: readonly [number, number, number],
  specifier: string,
  flow: boolean,
  empty: boolean
): string => {
  const entry = `"${PACKAGE_NAME}": ${specifier}`

  if (flow) {
    const position = range[0] + 1
    const separator = empty ? '' : ', '

    return `${source.slice(0, position)}${entry}${separator}${source.slice(position)}`
  }

  const position = empty ? range[2] : source.lastIndexOf('\n', range[0] - 1) + 1
  const indentation = empty ? '  ' : source.slice(position, range[0])
  const newline = source.includes('\r\n') ? '\r\n' : '\n'
  const leadingNewline = position > 0 && source[position - 1] !== '\n' ? newline : ''

  return `${source.slice(0, position)}${leadingNewline}${indentation}${entry}${newline}${source.slice(position)}`
}

const assertCatalogEntries = (entries: Pair[], path: string): void => {
  for (const { key, value } of entries) {
    if (!isScalar(key) || typeof key.value !== 'string' || !isScalar(value) || typeof value.value !== 'string') {
      throw new Error(`Invalid pnpm catalog: expected dependency names and versions as strings: ${path}`)
    }
  }
}

const isEmptyCatalog = (catalog: unknown): catalog is Scalar<null> =>
  isScalar(catalog) && catalog.value === null && catalog.range?.[0] === catalog.range?.[1]

const readPnpmCatalog = (source: string, path: string): YAMLMap | Scalar<null> | undefined => {
  const document = parseDocument(source)

  if (document.errors.length > 0 || !isMap(document.contents)) {
    throw new Error(`Cannot update invalid pnpm workspace configuration: ${path}`)
  }

  const catalog = document.get('catalog', true)

  if (catalog === undefined) return undefined

  if (isAlias(catalog)) {
    const resolved = catalog.resolve(document)

    if (isMap(resolved) && resolved.has(PACKAGE_NAME)) {
      assertCatalogEntries(resolved.items, path)

      return resolved
    }

    throw new Error(`Cannot repair an aliased pnpm catalog; define a separate default catalog: ${path}`)
  }

  if (isMap(catalog)) {
    assertCatalogEntries(catalog.items, path)

    return catalog
  }

  if (isEmptyCatalog(catalog)) return catalog

  throw new Error(`Invalid pnpm catalog: expected a dependency mapping: ${path}`)
}

const analyzePnpmCatalog = (source: string, path: string, specifier: string): PnpmCatalogConfiguration => {
  const catalog = readPnpmCatalog(source, path)

  if (catalog === undefined) return { specifier }

  if (isMap(catalog) && catalog.has(PACKAGE_NAME)) return { specifier: 'catalog:' }

  if (catalog.anchor !== undefined) {
    throw new Error(`Cannot repair an anchored pnpm catalog; define a separate default catalog: ${path}`)
  }

  if (catalog.range === undefined || catalog.range === null) {
    throw new Error(`Cannot locate pnpm catalog in workspace configuration: ${path}`)
  }

  const flow = isMap(catalog) && catalog.flow === true
  const empty = isMap(catalog) ? catalog.items.length === 0 : true

  return {
    file: {
      original: source,
      path,
      source: insertCatalogEntry(source, catalog.range, specifier, flow, empty)
    },
    specifier: 'catalog:'
  }
}

export const configurePnpmCatalog = async (
  cwd: string,
  manifest: PackageManifest,
  packageManager: PackageManager,
  version: string
): Promise<PnpmCatalogConfiguration> => {
  const defaultSpecifier = `^${version}`

  if (!shouldConfigurePnpmCatalog(manifest, packageManager)) {
    return { specifier: defaultSpecifier }
  }

  const workspacePath = join(cwd, 'pnpm-workspace.yaml')
  const source = await readOptionalFile(workspacePath)

  const configuration =
    source === undefined ? { specifier: defaultSpecifier } : analyzePnpmCatalog(source, workspacePath, defaultSpecifier)

  return { ...configuration, input: { original: source, path: workspacePath } }
}
