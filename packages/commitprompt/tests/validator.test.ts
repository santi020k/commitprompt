import conventionalConfig from '@commitlint/config-conventional'
import { beforeEach, describe, expect, test, vi } from 'vitest'

import { DEFAULT_COMMIT_TYPES } from '../src/constants.js'
import { createCommitlintValidator } from '../src/validator.js'

const mocks = vi.hoisted(() => ({
  lint: vi.fn(),
  loadConfiguration: vi.fn(),
  loadParserPreset: vi.fn()
}))

vi.mock('@commitlint/lint', () => ({ default: mocks.lint }))
vi.mock('../src/configuration.js', () => ({
  loadBundledParserPreset: mocks.loadParserPreset,
  loadCommitlintConfiguration: mocks.loadConfiguration
}))

describe('createCommitlintValidator', () => {
  beforeEach(() => {
    mocks.lint.mockReset()
    mocks.loadConfiguration.mockReset()
    mocks.loadParserPreset.mockReset()
    mocks.loadParserPreset.mockResolvedValue({ parserOpts: { headerPattern: /^default$/ } })
    mocks.loadConfiguration.mockResolvedValue({
      defaultIgnores: true,
      extends: ['@commitlint/config-conventional'],
      formatter: '',
      helpUrl: 'https://commitlint.js.org',
      ignores: [],
      parserPreset: {
        parserOpts: {
          headerPattern: /^(.*)$/
        }
      },
      plugins: {},
      prompt: {},
      rules: {
        'type-empty': [2, 'never']
      }
    })
    mocks.lint.mockResolvedValue({
      errors: [],
      input: 'feat: add validation',
      valid: true,
      warnings: []
    })
  })

  test('loads repository configuration and maps a valid report', async () => {
    const validator = createCommitlintValidator('/project')

    await expect(validator.validate('feat: add validation')).resolves.toEqual({
      errors: [],
      valid: true,
      warnings: []
    })
    expect(mocks.loadConfiguration).toHaveBeenCalledExactlyOnceWith('/project')
    expect(mocks.lint).toHaveBeenCalledWith(
      'feat: add validation', { 'type-empty': [2, 'never'] }, expect.objectContaining({
        parserOpts: {
          headerPattern: /^(.*)$/
        }
      })
    )
    await expect(validator.getScopes()).resolves.toEqual([])
    await expect(validator.getTypes()).resolves.toHaveLength(11)
  })

  test('maps errors and warnings without invalid parser options', async () => {
    mocks.loadConfiguration.mockResolvedValue({
      defaultIgnores: true,
      extends: [],
      formatter: '',
      helpUrl: '',
      ignores: [],
      parserPreset: { parserOpts: 'invalid' },
      plugins: {},
      prompt: {},
      rules: {}
    })
    mocks.lint.mockResolvedValue({
      errors: [{ message: 'type may not be empty', name: 'type-empty' }],
      input: 'invalid',
      valid: false,
      warnings: [{ message: 'subject is long', name: 'subject-max-length' }]
    })

    await expect(
      createCommitlintValidator('/project').validate('invalid')
    ).resolves.toEqual({
      errors: ['type-empty: type may not be empty'],
      valid: false,
      warnings: ['subject-max-length: subject is long']
    })
    expect(mocks.lint.mock.calls[0]?.[2]).not.toHaveProperty('parserOpts')
  })

  test('uses built-in conventional rules when the repository has no config', async () => {
    mocks.loadConfiguration.mockResolvedValue({
      defaultIgnores: true,
      extends: [],
      formatter: '',
      helpUrl: '',
      ignores: [],
      parserPreset: undefined,
      plugins: {},
      prompt: {},
      rules: {}
    })

    const validator = createCommitlintValidator('/project')

    await validator.validate('feat: use defaults')
    await expect(validator.getTypes()).resolves.toEqual(DEFAULT_COMMIT_TYPES)

    const ruleNames = Object.keys(
      mocks.lint.mock.calls[0]?.[1] as Record<string, unknown>
    )

    expect(ruleNames).toEqual(expect.arrayContaining([
      'subject-empty',
      'type-enum'
    ]))
  })

  test('retains non-rule settings when supplying built-in rules', async () => {
    const ignore = (message: string) => message.startsWith('release:')

    mocks.loadConfiguration.mockResolvedValue({
      defaultIgnores: false,
      extends: [],
      formatter: '',
      helpUrl: 'https://example.com/commit-help',
      ignores: [ignore],
      parserPreset: undefined,
      plugins: {},
      prompt: {},
      rules: {}
    })

    await createCommitlintValidator('/project').validate('feat: use defaults')

    expect(mocks.lint).toHaveBeenCalledWith('feat: use defaults', conventionalConfig.rules, expect.objectContaining({
      defaultIgnores: false,
      helpUrl: 'https://example.com/commit-help',
      ignores: [ignore],
      parserOpts: { headerPattern: /^default$/ }
    }))
  })

  test('derives prompt types from the repository type-enum rule', async () => {
    mocks.loadConfiguration.mockResolvedValue({
      defaultIgnores: true,
      extends: [],
      formatter: '',
      helpUrl: '',
      ignores: [],
      parserPreset: undefined,
      plugins: {},
      prompt: {},
      rules: {
        'type-enum': [2, 'always', ['fix', 'release']]
      }
    })

    await expect(
      createCommitlintValidator('/project').getTypes()
    ).resolves.toEqual([
      { description: 'A bug fix', value: 'fix' },
      { description: 'A repository-defined change', value: 'release' }
    ])
  })

  test('keeps the curated order for the conventional type set', async () => {
    mocks.loadConfiguration.mockResolvedValue({
      defaultIgnores: true,
      extends: ['@commitlint/config-conventional'],
      formatter: '',
      helpUrl: '',
      ignores: [],
      parserPreset: undefined,
      plugins: {},
      prompt: {},
      rules: {
        'type-enum': [
          2,
          'always',
          [
            'build',
            'chore',
            'ci',
            'docs',
            'feat',
            'fix',
            'perf',
            'refactor',
            'revert',
            'style',
            'test'
          ]
        ]
      }
    })

    await expect(
      createCommitlintValidator('/project').getTypes()
    ).resolves.toEqual(DEFAULT_COMMIT_TYPES)
  })

  test('excludes types forbidden by a never rule', async () => {
    mocks.loadConfiguration.mockResolvedValue({
      defaultIgnores: true,
      extends: [],
      formatter: '',
      helpUrl: '',
      ignores: [],
      parserPreset: undefined,
      plugins: {},
      prompt: {},
      rules: {
        'type-enum': [2, 'never', ['chore', 'revert']]
      }
    })

    const types = await createCommitlintValidator('/project').getTypes()

    expect(types.map(type => type.value)).not.toContain('chore')
    expect(types.map(type => type.value)).not.toContain('revert')
    expect(types.map(type => type.value)).toContain('feat')
  })

  test('derives prompt scopes from the repository scope-enum rule', async () => {
    mocks.loadConfiguration.mockResolvedValue({
      defaultIgnores: true,
      extends: [],
      formatter: '',
      helpUrl: '',
      ignores: [],
      parserPreset: undefined,
      plugins: {},
      prompt: {},
      rules: {
        'scope-enum': [2, 'always', ['cli', 'docs', 'cli', '']]
      }
    })

    await expect(
      createCommitlintValidator('/project').getScopes()
    ).resolves.toEqual(['cli', 'docs'])
  })

  test.each([
    [0, 'always'],
    [2, 'never']
  ] as const)('does not suggest scopes for a %s %s rule', async (
    severity,
    condition
  ) => {
    mocks.loadConfiguration.mockResolvedValue({
      defaultIgnores: true,
      extends: [],
      formatter: '',
      helpUrl: '',
      ignores: [],
      parserPreset: undefined,
      plugins: {},
      prompt: {},
      rules: {
        'scope-enum': [severity, condition, ['internal']]
      }
    })

    await expect(
      createCommitlintValidator('/project').getScopes()
    ).resolves.toEqual([])
  })

  describe('repository prompt settings', () => {
    const configure = (overrides: Record<string, unknown>) => {
      mocks.loadConfiguration.mockResolvedValue({
        defaultIgnores: true,
        extends: [],
        formatter: '',
        helpUrl: '',
        ignores: [],
        parserPreset: undefined,
        plugins: {},
        prompt: {},
        rules: {},
        ...overrides
      })
    }

    test('uses repository type descriptions', async () => {
      configure({
        prompt: {
          questions: {
            type: {
              enum: {
                feat: { description: 'A customer-facing change' },
                fix: conventionalConfig.prompt.questions.type.enum.fix,
                infra: { description: ' Infrastructure changes ' },
                ops: { description: '' }
              }
            }
          }
        },
        rules: { 'type-enum': [2, 'always', ['feat', 'fix', 'infra', 'ops']] }
      })

      await expect(createCommitlintValidator('/project').getTypes()).resolves.toEqual([
        { description: 'A customer-facing change', value: 'feat' },
        { description: 'A bug fix', value: 'fix' },
        { description: 'Infrastructure changes', value: 'infra' },
        { description: 'A repository-defined change', value: 'ops' }
      ])
    })

    test('applies descriptions to the default types', async () => {
      configure({
        prompt: { questions: { type: { enum: { feat: { description: 'Custom' } } } } }
      })

      const types = await createCommitlintValidator('/project').getTypes()

      expect(types).toHaveLength(DEFAULT_COMMIT_TYPES.length)
      expect(types[0]).toEqual({ description: 'Custom', value: 'feat' })
    })

    test.each([
      [[2, 'never'], true],
      [[1, 'never'], false],
      [[0, 'never'], false],
      [[2, 'always'], false],
      [undefined, false]
    ])('reads scope-empty %j as required: %j', async (rule, expected) => {
      configure({ rules: { 'type-empty': [2, 'never'], ...(rule ? { 'scope-empty': rule } : {}) } })

      await expect(
        createCommitlintValidator('/project').isScopeRequired()
      ).resolves.toBe(expected)
    })
  })
})
