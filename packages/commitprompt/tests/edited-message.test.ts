import { describe, expect, test, vi } from 'vitest'

import { cleanMessageFile, type GitCleanup } from '../src/edited-message.js'

const scissors = '# ------------------------ >8 ------------------------'
const explanation = '# Do not modify or remove the line above.'
const diff = 'diff --git a/a b/a\n+added'
const notes = '# Please enter the commit message.\n#\n# On branch main\n#\tmodified: a\n#'
const modes = ['', 'default', 'strip', 'whitespace', 'verbatim', 'scissors']

const clean = (message: string, options: Partial<GitCleanup> = {}): string =>
  cleanMessageFile(message, {
    commentString: '#',
    editorSkipped: false,
    getStatusHeading: () => 'On branch main',
    mode: '',
    ...options
  })

describe('cleanMessageFile', () => {
  test.each([
    ['feat: add a flag\n\n# Changes to be committed:\n#\tnew file: a\n', '#', 'feat: add a flag'],
    ['# Intro\n\nfeat: add a flag\r\n\r\nBody.\r\n# End\r\n', '#', 'feat: add a flag\n\nBody.'],
    ['feat: add a flag\n\nSee #12.\n  # indented\n', '#', 'feat: add a flag\n\nSee #12.\n  # indented'],
    ['feat: add a flag\n\n# kept\n; dropped\n', ';', 'feat: add a flag\n\n# kept'],
    ['feat: add a flag\n\n//kept\n// dropped\n', '// ', 'feat: add a flag\n\n//kept'],
    ['\n \n feat: add a flag\n', '#', ' feat: add a flag'],
    ['# only comments\n', '#', '']
  ])('reads %j with %j comments', (message, commentString, expected) => {
    expect(clean(message, { commentString })).toBe(expected)
  })

  test.each([
    ['', false, true],
    ['default', false, true],
    ['strip', false, true],
    ['strip', true, true],
    ['', true, false],
    ['default', true, false],
    ['whitespace', false, false],
    ['verbatim', false, false],
    ['scissors', false, false]
  ])('with cleanup %j and a skipped editor %j, drops comments: %j', (mode, editorSkipped, drops) => {
    const message = 'feat: add a flag\n\n#\n# authored'

    expect(clean(message, { editorSkipped, mode })).toBe(drops ? 'feat: add a flag' : message)
  })

  test.each(modes)('cuts the verbose diff with cleanup %j', mode => {
    const message = `feat: add a flag\n\n${scissors}\n${explanation}\n${diff}`

    expect(clean(message, { mode })).toBe('feat: add a flag')
  })

  test.each(modes)('keeps an authored scissors line like Git with cleanup %j', mode => {
    const message = `feat: add a flag\n\nBody.\n${scissors}\nauthored below`

    expect(clean(message, { editorSkipped: true, mode })).toContain('authored below')
    expect(clean(message, { mode }).includes('authored below')).toBe(mode !== 'scissors')
  })

  test.each(modes)('keeps text below an authored scissors line and comment with cleanup %j', mode => {
    const message = `feat: add a flag\n\nBody.\n${scissors}\n# authored\nauthored below`

    expect(clean(message, { mode }).includes('authored below')).toBe(mode !== 'scissors')
  })

  test.each([
    ['only comments', '# authored'],
    ['a line that only resembles a diff', '# authored\ndiff between the two versions'],
    ['a line that only resembles a submodule', '# authored\nSubmodule updates are next']
  ])('keeps %s below an authored scissors line', (_content, below) => {
    const message = `feat: add a flag\n\nBody.\n${scissors}\n${below}`

    expect(clean(message, { mode: 'whitespace' })).toBe(message)
    expect(clean(message, { mode: 'verbatim' })).toBe(message)
  })

  test.each([
    'diff --cc a',
    'diff --combined a',
    'Submodule lib 1234567..89abcde:',
    'Submodule lib 0000000...89abcde (new submodule)',
    'Submodule lib contains modified content'
  ])('cuts at the Git scissors line above %j', below => {
    const message = `feat: add a flag\n\n${scissors}\n${explanation}\n${below}`

    expect(clean(message, { mode: 'verbatim' })).toBe('feat: add a flag')
  })

  test('recognizes the notes that Git writes when a caller skips the editor', () => {
    const message = `feat: add a flag\n\n${notes}`

    expect(clean(message, { editorSkipped: true })).toBe('feat: add a flag')
    expect(clean(`${message}\n${scissors}\n${explanation}\n${diff}`, { editorSkipped: true })).toBe('feat: add a flag')
    // In this mode, Git writes its notes between the scissors line and the diff.
    expect(
      clean(`feat: add a flag\n\n${scissors}\n${explanation}\n${notes}\n${diff}`, {
        editorSkipped: true,
        mode: 'scissors'
      })
    ).toBe('feat: add a flag')
  })

  test.each([
    ['a paragraph follows the heading', `feat: add a flag\n\n${notes}\n\nauthored`, 'On branch main'],
    ['the heading differs', `feat: add a flag\n\n${notes}`, 'On branch other'],
    ['the status cannot be read', `feat: add a flag\n\n${notes}`, undefined]
  ])('keeps comments when %s', (_reason, message, heading) => {
    expect(clean(message, { editorSkipped: true, getStatusHeading: () => heading })).toBe(message)
  })

  test('reads the status only when the message can contain notes', () => {
    const getStatusHeading = vi.fn(() => 'On branch main')

    clean('feat: add a flag\n\n# authored', { editorSkipped: true, getStatusHeading })

    expect(getStatusHeading).not.toHaveBeenCalled()
  })
})
