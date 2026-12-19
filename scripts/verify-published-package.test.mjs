import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { afterEach, describe, it as test } from 'node:test'

import {
  parseNpmViewValue,
  resolveVerificationAttempts,
  resolveVerificationInitialDelayMs
} from './release-verification-settings.mjs'

const repositoryRoot = resolve(import.meta.dirname, '..')

const scriptPath = resolve(repositoryRoot, 'scripts/verify-published-package.mjs')

describe('parseNpmViewValue', () => {
  test('reads the value that npm 11 prints', () => {
    assert.equal(parseNpmViewValue('"1.2.3"\n'), '1.2.3')
  })

  test('reads the one-entry array that npm 12 prints', () => {
    assert.equal(parseNpmViewValue('[\n  "1.2.3"\n]\n'), '1.2.3')
  })

  test('keeps an array with several entries', () => {
    assert.deepEqual(parseNpmViewValue('["1.2.3","1.2.4"]'), ['1.2.3', '1.2.4'])
  })
})

describe('resolveVerificationAttempts', () => {
  test('defaults to sixteen attempts when unset', () => {
    assert.equal(resolveVerificationAttempts(undefined), 16)
  })

  test('accepts a positive integer override', () => {
    assert.equal(resolveVerificationAttempts('3'), 3)
  })

  for (const invalidValue of ['0', '-1', 'abc', '', '1.5', 'NaN', 'Infinity', '9007199254740992']) {
    test(`rejects ${JSON.stringify(invalidValue)}`, () => {
      assert.throws(() => resolveVerificationAttempts(invalidValue), /NPM_VERIFY_ATTEMPTS must be a positive integer/u)
    })
  }
})

describe('resolveVerificationInitialDelayMs', () => {
  test('defaults to five thousand milliseconds when unset', () => {
    assert.equal(resolveVerificationInitialDelayMs(undefined), 5_000)
  })

  test('accepts a nonnegative override, including zero', () => {
    assert.equal(resolveVerificationInitialDelayMs('0'), 0)

    assert.equal(resolveVerificationInitialDelayMs('1500'), 1_500)

    assert.equal(resolveVerificationInitialDelayMs('0.5'), 0.5)
  })

  for (const invalidValue of ['-1', 'abc', 'NaN', 'Infinity']) {
    test(`rejects ${JSON.stringify(invalidValue)}`, () => {
      assert.throws(
        () => resolveVerificationInitialDelayMs(invalidValue),
        /NPM_VERIFY_DELAY_MS must be a nonnegative finite number/u
      )
    })
  }

  test('accepts the timer limit for the final scheduled retry', () => {
    assert.equal(resolveVerificationInitialDelayMs('2147483647', 2), 2_147_483_647)

    assert.equal(resolveVerificationInitialDelayMs('1073741823.5', 3), 1_073_741_823.5)
  })

  test('rejects a delay above the timer limit even without retries', () => {
    assert.throws(
      () => resolveVerificationInitialDelayMs('2147483648', 1),
      /keep every retry delay at or below 2147483647ms/u
    )
  })

  test('rejects overflow caused by retry multiplication', () => {
    assert.throws(
      () => resolveVerificationInitialDelayMs('1073741824', 3),
      /keep every retry delay at or below 2147483647ms/u
    )
  })

  test('validates the default delay against the configured attempts', () => {
    assert.throws(
      () => resolveVerificationInitialDelayMs(undefined, 1_073_743),
      /keep every retry delay at or below 2147483647ms/u
    )
  })

  test('accepts zero delay for every valid attempt count', () => {
    assert.equal(resolveVerificationInitialDelayMs('0', Number.MAX_SAFE_INTEGER), 0)
  })

  test('treats an empty string as zero, a valid nonnegative delay', () => {
    assert.equal(resolveVerificationInitialDelayMs(''), 0)
  })
})

describe('verify-published-package.mjs CLI behavior', () => {
  const emptyPathDirectories = []

  afterEach(() => {
    while (emptyPathDirectories.length > 0) {
      rmSync(emptyPathDirectories.pop(), { force: true, recursive: true })
    }
  })

  const runScript = environmentOverrides => {
    const emptyPathDirectory = mkdtempSync(join(tmpdir(), 'commitprompt-verify-path-'))

    emptyPathDirectories.push(emptyPathDirectory)

    return spawnSync(process.execPath, [scriptPath], {
      encoding: 'utf8',
      timeout: 5_000,
      env: {
        ...process.env,
        PACKAGE_NAME: 'commitprompt-verify-test',
        PACKAGE_VERSION: '1.2.3',
        NPM_VERIFY_ATTEMPTS: '1',
        NPM_VERIFY_DELAY_MS: '0',
        PATH: emptyPathDirectory,
        ...environmentOverrides
      }
    })
  }

  for (const invalidAttempts of ['0', '-1', 'abc', '', '1.5']) {
    test(`fails immediately without invoking npm for NPM_VERIFY_ATTEMPTS=${JSON.stringify(invalidAttempts)}`, () => {
      const result = runScript({ NPM_VERIFY_ATTEMPTS: invalidAttempts })

      assert.notEqual(result.status, 0)

      assert.match(result.stderr, /NPM_VERIFY_ATTEMPTS must be a positive integer/u)

      assert.doesNotMatch(result.stderr, /ENOENT/u)

      assert.doesNotMatch(result.stderr, /retrying in/u)
    })
  }

  for (const invalidDelay of ['-1', 'abc', 'NaN']) {
    test(`fails immediately without invoking npm for NPM_VERIFY_DELAY_MS=${JSON.stringify(invalidDelay)}`, () => {
      const result = runScript({ NPM_VERIFY_DELAY_MS: invalidDelay })

      assert.notEqual(result.status, 0)

      assert.match(result.stderr, /NPM_VERIFY_DELAY_MS must be a nonnegative finite number/u)

      assert.doesNotMatch(result.stderr, /ENOENT/u)

      assert.doesNotMatch(result.stderr, /retrying in/u)
    })
  }

  for (const retrySettings of [
    { NPM_VERIFY_DELAY_MS: '2147483648' },
    { NPM_VERIFY_ATTEMPTS: '3', NPM_VERIFY_DELAY_MS: '1073741824' },
    { NPM_VERIFY_ATTEMPTS: '1073743', NPM_VERIFY_DELAY_MS: undefined }
  ]) {
    test(`rejects timer overflow before invoking npm: ${JSON.stringify(retrySettings)}`, () => {
      const result = runScript(retrySettings)

      assert.notEqual(result.status, 0)

      assert.match(result.stderr, /keep every retry delay at or below 2147483647ms/u)

      assert.doesNotMatch(result.stderr, /ENOENT|retrying in|TimeoutOverflowWarning/u)
    })
  }

  test('treats an empty NPM_VERIFY_DELAY_MS as a valid zero-millisecond delay', () => {
    const result = runScript({
      NPM_VERIFY_ATTEMPTS: '2',
      NPM_VERIFY_DELAY_MS: ''
    })

    assert.notEqual(result.status, 0)

    assert.doesNotMatch(result.stderr, /NPM_VERIFY_DELAY_MS must be a nonnegative finite number/u)

    assert.match(result.stderr, /retrying in 0ms/u)

    assert.match(result.stderr, /ENOENT/u)
  })

  test('requires a package name and version before validating retry settings', () => {
    const result = runScript({
      NPM_VERIFY_ATTEMPTS: '0',
      PACKAGE_NAME: ''
    })

    assert.notEqual(result.status, 0)

    assert.match(result.stderr, /A package name and version are required for verification\./u)
  })

  test('keeps waiting while npm lists the version but not its download', { skip: process.platform === 'win32' }, () => {
    const binaryDirectory = mkdtempSync(join(tmpdir(), 'commitprompt-verify-npm-'))

    emptyPathDirectories.push(binaryDirectory)

    const npmScript = `#!/bin/sh
if [ "$3" = dist.tarball ]; then
  echo '"http://127.0.0.1:1/package.tgz"'
else
  echo '"1.2.3"'
fi
`

    writeFileSync(join(binaryDirectory, 'npm'), npmScript, { mode: 0o755 })

    const result = runScript({ NPM_VERIFY_ATTEMPTS: '2', PATH: binaryDirectory })

    assert.notEqual(result.status, 0)

    assert.match(result.stderr, /retrying in 0ms/u)

    assert.match(result.stderr, /fetch failed/u)

    assert.doesNotMatch(result.stdout, /Verified/u)
  })

  test('runs the full retry loop for a valid configuration', () => {
    const result = runScript({
      NPM_VERIFY_ATTEMPTS: '3',
      NPM_VERIFY_DELAY_MS: '0'
    })

    assert.notEqual(result.status, 0)

    assert.doesNotMatch(result.stderr, /NPM_VERIFY_ATTEMPTS must be a positive integer/u)

    assert.doesNotMatch(result.stderr, /NPM_VERIFY_DELAY_MS must be a nonnegative finite number/u)

    const retryMessages = result.stderr.match(/retrying in \d+ms/gu) ?? []

    assert.equal(retryMessages.length, 2)

    assert.match(result.stderr, /ENOENT/u)
  })
})
