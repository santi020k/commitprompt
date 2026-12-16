import { describe, expect, test, vi } from 'vitest'

import { collectCommitAnswers, confirmCommit, confirmRetry } from '../src/prompt.js'
import type { Prompt } from '../src/types.js'

const createPrompt = (answers: string[]): Prompt => ({
  close: vi.fn(),
  question: vi.fn(() => {
    const answer = answers.shift()

    if (answer === undefined) throw new Error('No prompt answers remaining.')

    return Promise.resolve(answer)
  })
})

describe('collectCommitAnswers', () => {
  test('accepts a numbered type and optional values', async () => {
    const prompt = createPrompt(['1', 'cli', 'add prompt', '', 'n', 'Closes #1'])

    await expect(
      collectCommitAnswers(prompt, [{ description: 'A feature', value: 'feat' }], vi.fn(), vi.fn())
    ).resolves.toEqual({
      body: '',
      breaking: '',
      issues: 'Closes #1',
      scope: 'cli',
      subject: 'add prompt',
      type: 'feat'
    })
  })

  test('retries invalid and required answers', async () => {
    const prompt = createPrompt([
      'unknown',
      'fix',
      '',
      '',
      'repair selection',
      '',
      'maybe',
      'yes',
      '',
      'remove the old command',
      ''
    ])
    const error = vi.fn()

    const answers = await collectCommitAnswers(prompt, [{ description: 'A bug fix', value: 'fix' }], vi.fn(), error)

    expect(answers.breaking).toBe('remove the old command')
    expect(error).toHaveBeenCalledTimes(4)
  })

  test('collects a multiline body', async () => {
    const prompt = createPrompt(['feat', '', 'add prompt', 'First paragraph.', 'Second paragraph.', '', 'n', ''])

    const answers = await collectCommitAnswers(prompt, [{ description: 'A feature', value: 'feat' }], vi.fn(), vi.fn())

    expect(answers.body).toBe('First paragraph.\nSecond paragraph.')
  })

  test('accepts a configured scope by number', async () => {
    const prompt = createPrompt(['feat', '2', 'update docs', '', 'n', ''])
    const log = vi.fn()

    const answers = await collectCommitAnswers(prompt, [{ description: 'A feature', value: 'feat' }], log, vi.fn(), [
      'cli',
      'docs'
    ])

    expect(answers.scope).toBe('docs')
    expect(log).toHaveBeenCalledWith('Select the scope of change:')
  })

  test('accepts an empty configured scope and retries unknown scopes', async () => {
    const prompt = createPrompt(['feat', 'unknown', '', 'update project', '', 'n', ''])
    const error = vi.fn()

    const answers = await collectCommitAnswers(prompt, [{ description: 'A feature', value: 'feat' }], vi.fn(), error, [
      'cli',
      'docs'
    ])

    expect(answers.scope).toBe('')
    expect(error).toHaveBeenCalledWith('Choose 1-2, enter a listed scope, or leave it empty.')
  })

  test.each(['2024', '0', '-1', '1e3'])(
    'accepts numeric-looking configured types and scopes by name: %s',
    async value => {
      const prompt = createPrompt([value, value, 'update project', '', 'n', ''])
      const error = vi.fn()
      const answers = await collectCommitAnswers(
        prompt,
        [
          { description: 'A feature', value: 'feat' },
          { description: 'Custom type', value }
        ],
        vi.fn(),
        error,
        ['cli', value]
      )

      expect(answers.type).toBe(value)
      expect(answers.scope).toBe(value)
      expect(error).not.toHaveBeenCalled()
    }
  )

  test('keeps numbered selections ahead of ambiguous numeric names', async () => {
    const answers = await collectCommitAnswers(
      createPrompt(['1', '1', 'update project', '', 'n', '']),
      [
        { description: 'A feature', value: 'feat' },
        { description: 'Custom type', value: '1' }
      ],
      vi.fn(),
      vi.fn(),
      ['cli', '1']
    )

    expect(answers.type).toBe('feat')
    expect(answers.scope).toBe('cli')
  })

  test.each(['FEATURE', 'feature', 'Feature'])(
    'selects configured type names case-insensitively and preserves their case: %s',
    async selection => {
      const error = vi.fn()
      const answers = await collectCommitAnswers(
        createPrompt([selection, '', 'update project', '', 'n', '']),
        [{ description: 'A configured feature', value: 'FEATURE' }],
        vi.fn(),
        error
      )

      expect(answers.type).toBe('FEATURE')
      expect(error).not.toHaveBeenCalled()
    }
  )

  const previous = {
    body: 'Old body',
    breaking: 'old break',
    issues: 'Closes #1',
    scope: '1',
    subject: 'old subject',
    type: 'feat'
  }

  test.each([[['cli', '1']], [[]]])('keeps or clears previous answers with scopes %j', async scopes => {
    const types = [{ description: 'A feature', value: 'feat' }]

    await expect(
      collectCommitAnswers(createPrompt(['', '', '', '', '', '', '']), types, vi.fn(), vi.fn(), scopes, previous)
    ).resolves.toEqual(previous)

    await expect(
      collectCommitAnswers(createPrompt(['', '-', '', '-', 'n', '-']), types, vi.fn(), vi.fn(), scopes, previous)
    ).resolves.toEqual({ ...previous, body: '', breaking: '', issues: '', scope: '' })
  })

  test('rejects an empty type list', async () => {
    await expect(collectCommitAnswers(createPrompt([]), [], vi.fn(), vi.fn())).rejects.toThrow(
      'At least one commit type is required.'
    )
  })
})

describe('confirmCommit', () => {
  test('defaults to no', async () => {
    await expect(confirmCommit(createPrompt(['']), vi.fn())).resolves.toBe(false)
  })

  test('defaults revision to yes', async () => {
    await expect(confirmRetry(createPrompt(['']), vi.fn())).resolves.toBe(true)
  })
})

describe('a required scope', () => {
  const types = [{ description: 'A feature', value: 'feat' }]

  test.each([
    { answers: ['', 'unknown', '2'], expected: 'docs', scopes: ['cli', 'docs'] },
    { answers: ['', 'api'], expected: 'api', scopes: [] }
  ])('is requested until it is valid with $scopes', async ({ answers, expected, scopes }) => {
    const prompt = createPrompt(['feat', ...answers, 'add prompt', '', 'n', ''])
    const error = vi.fn()

    const result = await collectCommitAnswers(prompt, types, vi.fn(), error, scopes, undefined, true)

    expect(result.scope).toBe(expected)
    expect(error).toHaveBeenCalledWith('A value is required.')
    expect(prompt.question).toHaveBeenCalledWith('Scope: ')
  })

  test('keeps the previous scope when revising', async () => {
    const prompt = createPrompt(['', '', '', '', '', ''])

    const result = await collectCommitAnswers(
      prompt,
      types,
      vi.fn(),
      vi.fn(),
      ['cli', 'docs'],
      {
        body: '',
        breaking: '',
        issues: '',
        scope: 'docs',
        subject: 'add prompt',
        type: 'feat'
      },
      true
    )

    expect(result.scope).toBe('docs')
    expect(prompt.question).toHaveBeenCalledWith('Scope [docs]: ')
  })

  test('keeps a previous numeric scope instead of reading it as a position', async () => {
    const result = await collectCommitAnswers(
      createPrompt(['', '', '', '', '', '']),
      types,
      vi.fn(),
      vi.fn(),
      ['2', 'cli'],
      {
        body: '',
        breaking: '',
        issues: '',
        scope: '2',
        subject: 'add prompt',
        type: 'feat'
      },
      true
    )

    expect(result.scope).toBe('2')
  })
})
