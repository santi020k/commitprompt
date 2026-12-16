import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, beforeEach, describe, expect, test } from 'vitest'

import { createCommitlintValidator } from '../src/validator.js'

describe('validation without a repository configuration', () => {
  let directory = ''

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'commitprompt-defaults-'))
  })

  afterEach(async () => {
    await rm(directory, { force: true, recursive: true })
  })

  test.each([
    'feat: add validation',
    'feat!: drop Node.js 20',
    'feat(cli)!: drop Node.js 20',
    'feat(cli)!: drop Node.js 20\n\nBREAKING CHANGE: require Node.js 22.18 or newer'
  ])('accepts %j', async message => {
    const result = await createCommitlintValidator(directory).validate(message)

    expect(result).toEqual({ errors: [], valid: true, warnings: [] })
  })

  test.each([
    ['feat!:', 'subject-empty'],
    ['unknown!: drop Node.js 20', 'type-enum'],
    ['feat!: Drop Node.js 20.', 'subject-full-stop']
  ])('still rejects %j', async (message, rule) => {
    const result = await createCommitlintValidator(directory).validate(message)

    expect(result.valid).toBe(false)
    expect(result.errors).toEqual(expect.arrayContaining([expect.stringContaining(rule)]))
  })
})
