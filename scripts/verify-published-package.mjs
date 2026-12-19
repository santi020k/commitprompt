import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import process from 'node:process'
import { setTimeout as delay } from 'node:timers/promises'

import {
  parseNpmViewValue,
  resolveVerificationAttempts,
  resolveVerificationInitialDelayMs
} from './release-verification-settings.mjs'

const repositoryRoot = resolve(import.meta.dirname, '..')

const metadata = JSON.parse(readFileSync(resolve(repositoryRoot, 'packages/commitprompt/package.json'), 'utf8'))

const packageName = process.env.PACKAGE_NAME ?? metadata.name
const expectedVersion = process.env.PACKAGE_VERSION ?? metadata.version

if (!packageName || !expectedVersion) {
  throw new Error('A package name and version are required for verification.')
}

const attempts = resolveVerificationAttempts(process.env.NPM_VERIFY_ATTEMPTS)

const initialDelay = resolveVerificationInitialDelayMs(process.env.NPM_VERIFY_DELAY_MS, attempts)

for (let attempt = 1; attempt <= attempts; attempt += 1) {
  try {
    const publishedVersion = execFileSync('npm', ['view', `${packageName}@${expectedVersion}`, 'version', '--json'], {
      encoding: 'utf8'
    }).trim()

    const parsedVersion = parseNpmViewValue(publishedVersion)

    if (parsedVersion !== expectedVersion) {
      throw new Error(`Expected ${packageName}@${expectedVersion}, received ${parsedVersion}.`)
    }

    const latestVersion = parseNpmViewValue(
      execFileSync('npm', ['view', packageName, 'dist-tags.latest', '--json'], { encoding: 'utf8' }).trim()
    )

    if (latestVersion !== expectedVersion) {
      throw new Error(`Expected the latest dist-tag to be ${expectedVersion}, received ${String(latestVersion)}.`)
    }

    const tarballUrl = parseNpmViewValue(
      execFileSync('npm', ['view', `${packageName}@${expectedVersion}`, 'dist.tarball', '--json'], { encoding: 'utf8' })
    )

    const download = await fetch(tarballUrl, { method: 'HEAD', signal: AbortSignal.timeout(30_000) })

    if (!download.ok) {
      throw new Error(`npm does not serve ${packageName}@${expectedVersion} yet (HTTP ${String(download.status)}).`)
    }

    process.stdout.write(`Verified ${packageName}@${expectedVersion}, its latest dist-tag, and its download on npm.\n`)

    break
  } catch (error) {
    if (attempt === attempts) throw error

    const wait = initialDelay * attempt

    process.stderr.write(`npm does not offer ${packageName}@${expectedVersion} yet; retrying in ${wait}ms.\n`)

    await delay(wait)
  }
}

execFileSync(process.execPath, [resolve(repositoryRoot, 'scripts/check-packed-install.mjs')], {
  env: {
    ...process.env,
    COMMITPROMPT_PACKAGE_SPEC: `${packageName}@${expectedVersion}`
  },
  stdio: 'inherit'
})

process.stdout.write(`Verified installed contents and consumer workflows for ${packageName}@${expectedVersion}.\n`)
