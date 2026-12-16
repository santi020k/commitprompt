import {
  existsSync,
  readFileSync
} from 'node:fs'
import { join } from 'node:path'
import {
  fileURLToPath,
  pathToFileURL
} from 'node:url'

import { isRecord } from '../guards.js'

import { isUnknownArray } from './guards.js'

const decodePercentEncoding = (value: string): string => value.replace(
  /%([0-9a-f]{2})/giu,
  (_match: string, hexadecimal: string) => String.fromCharCode(
    Number.parseInt(hexadecimal, 16)
  )
)

const isReservedSegment = (segment: string): boolean => ['.', '..', 'node_modules'].includes(segment.toLowerCase())

const isValidExportTarget = (target: string): boolean => target.startsWith('./') &&
  !target.slice(2).split(/[\\/]/u).some(
    segment => isReservedSegment(decodePercentEncoding(segment))
  )

const getArrayExport = (
  targets: unknown[],
  resolveTarget: (target: unknown) => string | null | undefined
): string | null | undefined => {
  let result: null | undefined = targets.length === 0 ? null : undefined

  for (const target of targets) {
    const resolved = resolveTarget(target)

    if (typeof resolved === 'string') return resolved

    if (resolved === null) result = null
  }

  return result
}

export const getConditionalExport = (value: unknown): string | null | undefined => {
  if (typeof value === 'string') {
    return isValidExportTarget(value) ? value : null
  }

  if (isUnknownArray(value)) return getArrayExport(value, getConditionalExport)

  if (value === null) return null

  if (!isRecord(value)) return value === undefined ? undefined : null

  for (const [condition, target] of Object.entries(value)) {
    if (!['import', 'node', 'default'].includes(condition)) continue

    const resolved = getConditionalExport(target)

    if (resolved !== undefined) return resolved
  }

  return undefined
}

export const getPackageParts = (
  specifier: string
): { name: string, subpath: string } => {
  const segments = specifier.split('/')

  const name = specifier.startsWith('@') ?
    segments.slice(0, 2).join('/') :
    segments[0] ?? specifier

  return {
    name,
    subpath: specifier.slice(name.length).replace(/^\//u, '')
  }
}

const isValidPatternMatch = (match: string): boolean => !/%(?:2f|5c)/iu.test(match) &&
  !decodePercentEncoding(match).split(/[\\/]/u).some(isReservedSegment)

const substitutePatternMatch = (value: unknown, match: string): unknown => {
  if (typeof value === 'string') return value.replaceAll('*', () => match)

  if (isUnknownArray(value)) {
    return value.map(entry => substitutePatternMatch(entry, match))
  }

  if (!isRecord(value)) return value

  return Object.fromEntries(
    Object.entries(value).map(
      ([condition, target]) => [condition, substitutePatternMatch(target, match)]
    )
  )
}

interface ExportPatternMatch {
  baseLength: number
  keyLength: number
  match: string
  value: unknown
}

const matchExportPattern = (
  key: string,
  value: unknown,
  requested: string
): ExportPatternMatch | undefined => {
  const asteriskIndex = key.indexOf('*')

  if (
    !key.startsWith('./') ||
    asteriskIndex === -1 ||
    key.includes('*', asteriskIndex + 1)
  ) {
    return undefined
  }

  const prefix = key.slice(0, asteriskIndex)
  const trailer = key.slice(asteriskIndex + 1)

  if (
    !requested.startsWith(prefix) ||
    !requested.endsWith(trailer) ||
    requested.length <= prefix.length + trailer.length
  ) {
    return undefined
  }

  const match = requested.slice(prefix.length, requested.length - trailer.length)

  return isValidPatternMatch(match) ?
    {
      baseLength: asteriskIndex + 1,
      keyLength: key.length,
      match,
      value
    } :
    undefined
}

export const getPatternExport = (
  exports: Record<string, unknown>,
  requested: string
): unknown => {
  let best: ExportPatternMatch | undefined

  for (const [key, value] of Object.entries(exports)) {
    const candidate = matchExportPattern(key, value, requested)

    if (
      candidate !== undefined &&
      (best === undefined ||
        candidate.baseLength > best.baseLength ||
        (candidate.baseLength === best.baseLength &&
          candidate.keyLength > best.keyLength))
    ) {
      best = candidate
    }
  }

  return best === undefined ?
    undefined :
    substitutePatternMatch(best.value, best.match)
}

export const getPackageExport = (
  manifest: Record<string, unknown>,
  subpath: string
): unknown => {
  if (subpath.length === 0) {
    return isRecord(manifest.exports) && '.' in manifest.exports ?
      manifest.exports['.'] :
      manifest.exports
  }

  if (!isRecord(manifest.exports)) return undefined

  const requested = `./${subpath}`

  return requested in manifest.exports ?
    manifest.exports[requested] :
    getPatternExport(manifest.exports, requested)
}

export const getPackageFallback = (
  manifest: Record<string, unknown>
): string => {
  if (typeof manifest.module === 'string') return manifest.module

  return typeof manifest.main === 'string' ? manifest.main : 'index.js'
}

export const resolvePackageEntry = (
  manifestPath: string,
  packageDirectory: string,
  subpath: string
): string | undefined => {
  const parsed: unknown = JSON.parse(readFileSync(manifestPath, 'utf8'))

  if (!isRecord(parsed)) return undefined

  const exportedPath = getConditionalExport(
    getPackageExport(parsed, subpath)
  )

  if (
    typeof exportedPath !== 'string' &&
    (parsed.exports !== undefined || subpath.length > 0)
  ) {
    return undefined
  }

  const resolved = typeof exportedPath === 'string' ?
    fileURLToPath(new URL(exportedPath, pathToFileURL(`${packageDirectory}/`))) :
    join(packageDirectory, getPackageFallback(parsed))

  return existsSync(resolved) ? resolved : undefined
}
