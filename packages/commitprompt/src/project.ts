import { chmod, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileExists, readOptionalFile, withLockFile, writeFileAtomically } from './files.js'
import { getInstalledPackageVersion } from './package-metadata.js'
import { PACKAGE_NAME } from './project/constants.js'
import { analyzeHuskyHook, configureHuskyManifest } from './project/husky-hook.js'
import { analyzeInstructionFiles } from './project/instruction-files.js'
import type { PackageManifest } from './project/manifest.js'
import {
  findObsoleteConfiguration,
  getUpdatedManifestSource,
  parseManifest,
  setDependency,
  setScript
} from './project/manifest.js'
import { detectPackageManager } from './project/package-manager.js'
import type { PnpmCatalogConfiguration } from './project/pnpm-catalog.js'
import { configurePnpmCatalog } from './project/pnpm-catalog.js'
import { analyzeQualityHook } from './project/quality-hook.js'
import { findProjectRoot } from './project/root.js'
import type {
  HookConfiguration,
  PendingFile,
  PlannedInput,
  ProjectSetupAction,
  ProjectSetupActionId,
  ProjectSetupOptions,
  ProjectSetupResult
} from './project/types.js'

const COMMIT_SCRIPT = 'commitprompt'
const LOCK_FILE = '.commitprompt-setup.lock'
const QUALITY_CONFIGURATION_FILE = 'quality.yml'

type HookActionId = Extract<ProjectSetupActionId, 'husky-hook' | 'quality-hook'>

const getDefaultActions = (hookAction: HookActionId): readonly ProjectSetupActionId[] => [
  'dependency',
  'commit-script',
  hookAction,
  'agents-instructions',
  'copilot-instructions',
  'agent-skill',
  'claude-skill'
]

/**
 * Husky generates and ignores its `_` folder, which can outlive a move to another
 * hook manager, so only another entry shows that Husky runs the hooks.
 */
const hasHuskyHooks = async (root: string): Promise<boolean> => {
  try {
    return (await readdir(join(root, '.husky'))).some(entry => entry !== '_')
  } catch {
    return false
  }
}

const usesHusky = async (root: string, manifest: PackageManifest): Promise<boolean> =>
  manifest.dependencies?.husky !== undefined ||
  manifest.devDependencies?.husky !== undefined ||
  (await hasHuskyHooks(root))

/**
 * A repository with a Quality configuration gets a Quality hook step by default,
 * because Quality runs its Git hooks. One where Husky already runs them keeps Husky.
 */
const getDefaultHookAction = async (root: string, manifest: PackageManifest): Promise<HookActionId> => {
  const usesQuality = await fileExists(join(root, QUALITY_CONFIGURATION_FILE))

  return usesQuality && !(await usesHusky(root, manifest)) ? 'quality-hook' : 'husky-hook'
}

interface ManifestConfiguration {
  actions: ProjectSetupAction[]
  hookChanged: boolean
}

const configureManifest = (
  manifest: PackageManifest,
  dependencySpecifier: string,
  manifestPath: string,
  selectedActions: ReadonlySet<ProjectSetupActionId>
): ManifestConfiguration => {
  const actions: ProjectSetupAction[] = []

  if (selectedActions.has('dependency')) {
    const dependencyChanged = setDependency(manifest, PACKAGE_NAME, dependencySpecifier)

    actions.push({
      changed: dependencyChanged,
      id: 'dependency',
      path: manifestPath
    })
  }

  if (selectedActions.has('commit-script')) {
    const commitScriptChanged = setScript(manifest, 'commit', COMMIT_SCRIPT)

    actions.push({
      changed: commitScriptChanged,
      id: 'commit-script',
      path: manifestPath
    })
  }

  return {
    actions,
    hookChanged: selectedActions.has('husky-hook') && configureHuskyManifest(manifest)
  }
}

/** Writes the files in order, unless one that the plan was based on has changed. */
const writeProjectFiles = async (
  root: string,
  inputs: readonly PlannedInput[],
  files: readonly PendingFile[]
): Promise<void> => {
  if (files.length === 0) return

  await withLockFile(join(root, LOCK_FILE), async () => {
    for (const { original, path } of [...inputs, ...files]) {
      if ((await readOptionalFile(path)) !== original) {
        throw new Error(`${path} changed during setup. Run setup again.`)
      }
    }

    for (const file of files) {
      await writeFileAtomically(file.path, file.source)

      if (file.executable) await chmod(file.path, 0o755)
    }
  })
}

const getSelectedActions = async (
  selectedActionIds: readonly ProjectSetupActionId[] | undefined,
  root: string,
  manifest: PackageManifest
): Promise<ReadonlySet<ProjectSetupActionId>> => {
  const selectedActions = new Set(selectedActionIds ?? getDefaultActions(await getDefaultHookAction(root, manifest)))

  if (selectedActions.size === 0) {
    throw new Error('Project setup requires at least one action.')
  }

  return selectedActions
}

const appendHookConfiguration = (
  actions: ProjectSetupAction[],
  files: PendingFile[],
  hook: HookConfiguration
): void => {
  if (hook.action !== undefined) actions.push(hook.action)

  if (hook.file !== undefined) files.push(hook.file)
}

const isAppliedChange = (check: boolean, dryRun: boolean, drift: boolean): boolean => !check && !dryRun && drift

const reportCatalogChange = (actions: ProjectSetupAction[], configuration: PnpmCatalogConfiguration): void => {
  if (configuration.file === undefined) return

  const dependencyAction = actions.find(action => action.id === 'dependency')

  if (dependencyAction === undefined) return

  if (!dependencyAction.changed) dependencyAction.path = configuration.file.path

  dependencyAction.changed = true
}

export const setupProject = async ({
  actions: selectedActionIds,
  check = false,
  cwd,
  dryRun = false,
  packageVersion
}: ProjectSetupOptions): Promise<ProjectSetupResult> => {
  const root = await findProjectRoot(cwd)
  const manifestPath = join(root, 'package.json')
  const originalManifestSource = await readFile(manifestPath, 'utf8')
  const originalManifest = parseManifest(originalManifestSource, manifestPath)
  const manifest = structuredClone(originalManifest)
  const packageManager = await detectPackageManager(root, manifest)
  const version = packageVersion ?? (await getInstalledPackageVersion())
  const selectedActions = await getSelectedActions(selectedActionIds, root, originalManifest)

  const catalogConfiguration: PnpmCatalogConfiguration = selectedActions.has('dependency')
    ? await configurePnpmCatalog(root, manifest, packageManager, version)
    : { specifier: `^${version}` }

  const manifestConfiguration = configureManifest(
    manifest,
    catalogConfiguration.specifier,
    manifestPath,
    selectedActions
  )

  const manifestChanged =
    manifestConfiguration.hookChanged || manifestConfiguration.actions.some(action => action.changed)

  reportCatalogChange(manifestConfiguration.actions, catalogConfiguration)

  const instructionConfiguration = await analyzeInstructionFiles(root, selectedActions)

  const hookConfiguration = await analyzeQualityHook(root, packageManager, selectedActions)

  const huskyHookConfiguration = await analyzeHuskyHook(root, manifestConfiguration.hookChanged, selectedActions)

  const actions = [...manifestConfiguration.actions]
  const updatedManifestSource = getUpdatedManifestSource(manifest, originalManifestSource, manifestChanged)
  const pendingFiles: PendingFile[] = []

  // The catalog goes first, so an interrupted setup never leaves a manifest with an unknown reference.
  if (catalogConfiguration.file !== undefined) pendingFiles.push(catalogConfiguration.file)

  if (updatedManifestSource !== originalManifestSource) {
    pendingFiles.push({ original: originalManifestSource, path: manifestPath, source: updatedManifestSource })
  }

  pendingFiles.push(...instructionConfiguration.files)

  appendHookConfiguration(actions, pendingFiles, hookConfiguration)

  appendHookConfiguration(actions, pendingFiles, huskyHookConfiguration)

  actions.push(...instructionConfiguration.actions)

  if (!check && !dryRun) {
    const inputs: PlannedInput[] = [{ original: originalManifestSource, path: manifestPath }]

    if (catalogConfiguration.input !== undefined) inputs.push(catalogConfiguration.input)

    await writeProjectFiles(root, inputs, pendingFiles)
  }

  const drift = actions.some(action => action.changed)

  return {
    actions,
    changed: isAppliedChange(check, dryRun, drift),
    drift,
    obsolete: findObsoleteConfiguration(originalManifest),
    packageManager,
    root
  }
}
