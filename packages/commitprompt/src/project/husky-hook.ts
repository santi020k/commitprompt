import { join } from 'node:path'

import { readOptionalFile } from '../files.js'
import { replaceGuardedSection } from '../guarded-section.js'

import type { PackageManifest } from './manifest.js'
import { setDependency, setScript } from './manifest.js'
import type { HookConfiguration, ProjectSetupAction, ProjectSetupActionId } from './types.js'

const HUSKY_VERSION = '^9.1.7'
const HOOK_COMMAND = 'commitprompt validate --input "$1"'
const HOOK_START_MARKER = '# commitprompt:start'
const HOOK_END_MARKER = '# commitprompt:end'
const HOOK_SECTION = `${HOOK_START_MARKER}\n${HOOK_COMMAND}\n${HOOK_END_MARKER}`

/** Checks that every range in the version starts at Husky 9 or later. */
const requiresHusky9 = (manifest: PackageManifest): boolean =>
  (manifest.devDependencies?.husky ?? '')
    .split('||')
    .every(range => Number(/^[\^~>=v\s]*(\d+)/u.exec(range)?.[1] ?? 0) >= 9)

/**
 * Husky 8 and earlier install hooks only with `husky install`. That command
 * still works in version 9, so older and unknown versions use it.
 */
const ensurePrepareScript = (manifest: PackageManifest): boolean => {
  const existing = manifest.scripts?.prepare
  const isHusky9 = requiresHusky9(manifest)
  const installCommand = isHusky9 ? 'husky' : 'husky install'

  if (existing === undefined) return setScript(manifest, 'prepare', installCommand)

  if (!/(^|&&)\s*husky(?:\s|$)/u.test(existing)) {
    return setScript(manifest, 'prepare', `${existing} && ${installCommand}`)
  }

  if (!isHusky9) return false

  return setScript(manifest, 'prepare', existing.replace(/(^|&&)(\s*)husky install(?=\s*(?:&&|$))/gu, '$1$2husky'))
}

const KNOWN_COMMITLINT_INVOCATION = /(?:(?:pnpm\s+exec|npx|yarn)\s+)?commitlint\s+--edit\s+(?:"\$1"|'\$1'|\$1)/gu

const updateHook = (source: string | undefined): string => {
  // Replace only the obsolete validator command. Using `true` preserves any
  // surrounding `&&`, `if`, or multiline shell structure in an existing hook.
  const withoutKnownValidator = source?.replace(KNOWN_COMMITLINT_INVOCATION, 'true')

  return replaceGuardedSection(withoutKnownValidator, HOOK_SECTION, HOOK_START_MARKER, HOOK_END_MARKER)
}

export const configureHuskyManifest = (manifest: PackageManifest): boolean => {
  const dependencyChanged = setDependency(manifest, 'husky', HUSKY_VERSION)
  const prepareScriptChanged = ensurePrepareScript(manifest)

  return dependencyChanged || prepareScriptChanged
}

export const analyzeHuskyHook = async (
  cwd: string,
  manifestChanged: boolean,
  selectedActions: ReadonlySet<ProjectSetupActionId>
): Promise<HookConfiguration> => {
  if (!selectedActions.has('husky-hook')) return {}

  const hookPath = join(cwd, '.husky', 'commit-msg')
  const originalHook = await readOptionalFile(hookPath)
  const updatedHook = updateHook(originalHook)
  const changed = manifestChanged || updatedHook !== originalHook

  const action: ProjectSetupAction = {
    changed,
    id: 'husky-hook',
    path: hookPath
  }

  if (updatedHook === originalHook) return { action }

  return {
    action,
    file: {
      executable: true,
      original: originalHook,
      path: hookPath,
      source: updatedHook
    }
  }
}
