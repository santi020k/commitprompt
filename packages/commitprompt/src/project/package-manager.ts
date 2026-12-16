import { join } from 'node:path'

import { fileExists } from '../files.js'

import type { PackageManifest } from './manifest.js'
import type { PackageManager } from './types.js'

export const detectPackageManager = async (
  cwd: string,
  manifest: PackageManifest
): Promise<PackageManager> => {
  const declaredManager = manifest.packageManager?.split('@')[0]

  if (
    declaredManager === 'npm' ||
    declaredManager === 'pnpm' ||
    declaredManager === 'yarn'
  ) {
    return declaredManager
  }

  const lockfiles = await Promise.all([
    fileExists(join(cwd, 'pnpm-lock.yaml')),
    fileExists(join(cwd, 'yarn.lock')),
    fileExists(join(cwd, 'package-lock.json')),
    fileExists(join(cwd, 'npm-shrinkwrap.json'))
  ])

  if (lockfiles[0]) return 'pnpm'

  if (lockfiles[1]) return 'yarn'

  return 'npm'
}
