import { describe, expect, test, vi } from 'vitest'

import { runCommitFlow } from '../src/cli.js'
import type { GitClient, MessageValidator, Prompt, RunCommitFlowOptions } from '../src/types.js'

const createOptions = (answers: string[], overrides: Partial<RunCommitFlowOptions> = {}): RunCommitFlowOptions => {
  const git: GitClient = {
    commit: vi.fn(),
    hasStagedChanges: vi.fn(() => true)
  }
  const prompt: Prompt = {
    close: vi.fn(),
    question: vi.fn(() => Promise.resolve(answers.shift() ?? ''))
  }
  const validator: MessageValidator = {
    validate: vi.fn(() =>
      Promise.resolve({
        errors: [],
        valid: true,
        warnings: []
      })
    )
  }

  return {
    error: vi.fn(),
    git,
    log: vi.fn(),
    prompt,
    types: [{ description: 'A feature', value: 'feat' }],
    validator,
    ...overrides
  }
}

describe('runCommitFlow', () => {
  test('stops before prompting when nothing is staged', async () => {
    const options = createOptions([], {
      git: {
        commit: vi.fn(),
        hasStagedChanges: () => false
      }
    })

    await expect(runCommitFlow(options)).resolves.toBe(1)
    expect(options.prompt.question).not.toHaveBeenCalled()
    expect(options.prompt.close).toHaveBeenCalledOnce()
  })

  test('validates and creates a confirmed commit', async () => {
    const options = createOptions(['feat', '', 'add a prompt', '', '', '', 'yes'])

    await expect(runCommitFlow(options)).resolves.toBe(0)
    expect(options.validator.validate).toHaveBeenCalledWith('feat: add a prompt')
    expect(options.git.commit).toHaveBeenCalledWith('feat: add a prompt')
  })

  test('uses repository-defined scope choices', async () => {
    const options = createOptions(['feat', '2', 'update docs', '', 'n', '', 'yes'], {
      scopes: ['cli', 'docs']
    })

    await expect(runCommitFlow(options)).resolves.toBe(0)
    expect(options.validator.validate).toHaveBeenCalledWith('feat(docs): update docs')
  })

  test('accepts a suggested scope with Enter', async () => {
    const options = createOptions(['feat', '', 'update docs', '', 'n', '', 'yes'], {
      scopes: ['cli', 'docs'],
      suggestedScope: 'docs'
    })

    await expect(runCommitFlow(options)).resolves.toBe(0)
    expect(options.prompt.question).toHaveBeenCalledWith('Scope (optional) [docs; - to clear]: ')
    expect(options.validator.validate).toHaveBeenCalledWith('feat(docs): update docs')
  })

  test('replaces or clears a suggested free-form scope', async () => {
    const replaced = createOptions(['feat', 'api', 'add a route', '', 'n', '', 'yes'], { suggestedScope: 'web' })
    const cleared = createOptions(['feat', '-', 'add a route', '', 'n', '', 'yes'], { suggestedScope: 'web' })

    await expect(runCommitFlow(replaced)).resolves.toBe(0)
    await expect(runCommitFlow(cleared)).resolves.toBe(0)
    expect(replaced.validator.validate).toHaveBeenCalledWith('feat(api): add a route')
    expect(cleared.validator.validate).toHaveBeenCalledWith('feat: add a route')
  })

  test('does not offer the suggestion again after the scope is cleared', async () => {
    let validations = 0
    const options = createOptions(
      ['feat', '-', 'Bad subject', '', 'n', '', 'yes', '', '', 'add a route', '', 'n', '', 'yes'],
      {
        suggestedScope: 'web',
        validator: {
          validate: () => {
            validations++

            return Promise.resolve({
              errors: validations === 1 ? ['subject-case: must be lower-case'] : [],
              valid: validations > 1,
              warnings: []
            })
          }
        }
      }
    )

    await expect(runCommitFlow(options)).resolves.toBe(0)
    expect(options.git.commit).toHaveBeenCalledWith('feat: add a route')
  })

  test('does not commit an invalid message', async () => {
    const options = createOptions(['feat', '', 'Bad subject', '', 'n', '', 'no'], {
      validator: {
        validate: () =>
          Promise.resolve({
            errors: ['subject-case: must be lower-case'],
            valid: false,
            warnings: []
          })
      }
    })

    await expect(runCommitFlow(options)).resolves.toBe(1)
    expect(options.git.commit).not.toHaveBeenCalled()
    expect(options.error).toHaveBeenCalledWith('error: subject-case: must be lower-case')
  })

  test('lets the author revise an invalid message', async () => {
    const validator = {
      validate: vi
        .fn()
        .mockResolvedValueOnce({
          errors: ['subject-case: must be lower-case'],
          valid: false,
          warnings: []
        })
        .mockResolvedValueOnce({
          errors: [],
          valid: true,
          warnings: []
        })
    }
    const options = createOptions(
      ['feat', '', 'Bad subject', '', 'n', '', '', 'feat', '', 'repair subject', '', 'n', '', 'yes'],
      { validator }
    )

    await expect(runCommitFlow(options)).resolves.toBe(0)
    expect(validator.validate).toHaveBeenCalledTimes(2)
    expect(options.git.commit).toHaveBeenCalledWith('feat: repair subject')
  })

  test('keeps earlier answers when revising', async () => {
    const validate = vi
      .fn()
      .mockResolvedValueOnce({ errors: ['subject-case: lower'], valid: false, warnings: [] })
      .mockResolvedValueOnce({ errors: [], valid: true, warnings: [] })
    const options = createOptions(
      [
        'feat',
        'cli',
        'Bad subject',
        'First line.',
        'Second line.',
        '',
        'y',
        'drop v1',
        'Closes #1',
        'y',
        '',
        '',
        'repair subject',
        '',
        '',
        '',
        '',
        'y'
      ],
      { validator: { validate } }
    )

    await expect(runCommitFlow(options)).resolves.toBe(0)
    expect(options.git.commit).toHaveBeenCalledWith(
      'feat(cli)!: repair subject\n\nFirst line.\nSecond line.\n\nBREAKING CHANGE: drop v1\n\nCloses #1'
    )
    expect(options.prompt.question).toHaveBeenCalledWith('Short imperative description [Bad subject]: ')
  })

  test('returns success when the user cancels', async () => {
    const options = createOptions(['feat', '', 'add a prompt', '', '', '', 'no'])

    await expect(runCommitFlow(options)).resolves.toBe(0)
    expect(options.git.commit).not.toHaveBeenCalled()
    expect(options.log).toHaveBeenCalledWith('Commit cancelled.')
  })

  test('reports unexpected failures', async () => {
    const options = createOptions([], {
      git: {
        commit: vi.fn(),
        hasStagedChanges: () => {
          throw new Error('not a Git repository')
        }
      }
    })

    await expect(runCommitFlow(options)).resolves.toBe(1)
    expect(options.error).toHaveBeenCalledWith('not a Git repository')
  })

  describe('when Git rejects the commit', () => {
    const createFailingGit = (): GitClient => ({
      commit: vi.fn().mockImplementationOnce(() => {
        throw new Error('git commit failed.')
      }),
      hasStagedChanges: () => true
    })

    test('retries the same message', async () => {
      const git = createFailingGit()
      const options = createOptions(['feat', '', 'add a prompt', '', '', '', 'yes', 'what', ''], { git })

      await expect(runCommitFlow(options)).resolves.toBe(0)
      expect(git.commit).toHaveBeenCalledTimes(2)
      expect(git.commit).toHaveBeenLastCalledWith('feat: add a prompt')
      expect(options.error).toHaveBeenCalledWith('git commit failed.')
      expect(options.error).toHaveBeenCalledWith('Please answer retry, edit, or quit.')
    })

    test('keeps earlier answers when editing the message', async () => {
      const git = createFailingGit()
      const options = createOptions(
        ['feat', 'cli', 'add a prompt', '', '', '', 'yes', 'e', '', '', 'add a better prompt', '', '', '', 'yes'],
        { git }
      )

      await expect(runCommitFlow(options)).resolves.toBe(0)
      expect(git.commit).toHaveBeenLastCalledWith('feat(cli): add a better prompt')
    })

    test('prints the message when the author quits', async () => {
      const git = createFailingGit()
      const options = createOptions(['feat', '', 'add a prompt', '', '', '', 'yes', 'q'], { git })

      await expect(runCommitFlow(options)).resolves.toBe(1)
      expect(git.commit).toHaveBeenCalledOnce()
      expect(options.log).toHaveBeenLastCalledWith('Commit not created. Your message:\n\nfeat: add a prompt\n')
      expect(options.prompt.close).toHaveBeenCalledOnce()
    })
  })
})
