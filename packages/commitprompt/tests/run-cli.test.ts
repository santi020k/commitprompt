import { beforeEach, describe, expect, test, vi } from 'vitest'

import type { CommitlintClient, GitClient, Prompt } from '../src/types.js'

const mocks = vi.hoisted(() => ({
  createGitClient: vi.fn(),
  createInterface: vi.fn(),
  createValidator: vi.fn(),
  listStagedFiles: vi.fn()
}))

vi.mock('node:readline/promises', () => ({
  createInterface: mocks.createInterface
}))
vi.mock('../src/git.js', () => ({
  createGitClient: mocks.createGitClient,
  listStagedFiles: mocks.listStagedFiles
}))
vi.mock('../src/validator.js', () => ({
  createCommitlintValidator: mocks.createValidator
}))

const { runCli } = await import('../src/cli.js')

describe('runCli', () => {
  let prompt: Prompt

  beforeEach(() => {
    vi.restoreAllMocks()
    prompt = {
      close: vi.fn(),
      question: vi.fn()
    }
    mocks.createInterface.mockReturnValue(prompt)
    mocks.listStagedFiles.mockReturnValue(undefined)
    mocks.createGitClient.mockReturnValue({
      commit: vi.fn(),
      hasStagedChanges: () => false
    } satisfies GitClient)
    mocks.createValidator.mockReturnValue({
      getScopes: () => Promise.resolve([]),
      getTypes: () => Promise.resolve([{ description: 'A feature', value: 'feat' }]),
      isScopeRequired: () => Promise.resolve(false),
      validate: vi.fn()
    } satisfies CommitlintClient)
  })

  test('loads repository types before starting the flow', async () => {
    const error = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)

    await expect(runCli('/project')).resolves.toBe(1)

    expect(mocks.createGitClient).toHaveBeenCalledWith('/project')
    expect(mocks.createValidator).toHaveBeenCalledWith('/project')
    expect(error).toHaveBeenCalledWith('No staged changes. Stage the files you want to commit first.\n')
    expect(prompt.close).toHaveBeenCalledOnce()
  })

  test('offers a scope suggested by the staged files', async () => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
    vi.mocked(prompt.question).mockResolvedValue('')
    mocks.listStagedFiles.mockReturnValue({ paths: ['docs/guide.md'], root: '/project' })
    mocks.createGitClient.mockReturnValue({
      commit: vi.fn(),
      hasStagedChanges: () => true
    } satisfies GitClient)
    mocks.createValidator.mockReturnValue({
      getScopes: () => Promise.resolve(['cli', 'docs']),
      getTypes: () => Promise.resolve([{ description: 'A feature', value: 'feat' }]),
      isScopeRequired: () => Promise.resolve(false),
      validate: () => Promise.resolve({ errors: [], valid: true, warnings: [] })
    } satisfies CommitlintClient)
    vi.mocked(prompt.question)
      .mockResolvedValueOnce('feat')
      .mockResolvedValueOnce('')
      .mockResolvedValueOnce('update the guide')

    await expect(runCli('/project')).resolves.toBe(0)

    expect(mocks.listStagedFiles).toHaveBeenCalledWith('/project')
    expect(prompt.question).toHaveBeenCalledWith('Scope (optional) [docs; - to clear]: ')
  })

  test('drops a suggestion that the scope rules reject', async () => {
    vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
    vi.mocked(prompt.question).mockResolvedValue('')
    mocks.listStagedFiles.mockReturnValue({ paths: ['docs/guide.md'], root: '/project' })
    mocks.createGitClient.mockReturnValue({
      commit: vi.fn(),
      hasStagedChanges: () => true
    } satisfies GitClient)

    const validate = vi.fn((message: string) =>
      Promise.resolve(
        message.includes('(docs)')
          ? { errors: ['scope-empty: scope must be empty'], valid: false, warnings: [] }
          : { errors: [], valid: true, warnings: [] }
      )
    )

    mocks.createValidator.mockReturnValue({
      getScopes: () => Promise.resolve(['cli', 'docs']),
      getTypes: () => Promise.resolve([{ description: 'A feature', value: 'feat' }]),
      isScopeRequired: () => Promise.resolve(false),
      validate
    } satisfies CommitlintClient)
    vi.mocked(prompt.question)
      .mockResolvedValueOnce('feat')
      .mockResolvedValueOnce('')
      .mockResolvedValueOnce('update the guide')

    await expect(runCli('/project')).resolves.toBe(0)

    expect(validate).toHaveBeenCalledWith('feat(docs): check the suggested scope')
    expect(prompt.question).toHaveBeenCalledWith('Scope (optional): ')
    expect(prompt.question).not.toHaveBeenCalledWith('Scope (optional) [docs; - to clear]: ')
  })

  test('reports configuration loading failures', async () => {
    const error = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)

    mocks.createValidator.mockReturnValue({
      getScopes: () => Promise.resolve([]),
      getTypes: () => Promise.reject(new Error('configuration failed')),
      isScopeRequired: () => Promise.resolve(false),
      validate: vi.fn()
    } satisfies CommitlintClient)

    await expect(runCli('/project')).resolves.toBe(1)

    expect(error).toHaveBeenCalledWith('configuration failed\n')
    expect(prompt.close).toHaveBeenCalledOnce()
  })
})
