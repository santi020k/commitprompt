import { describe, expect, test } from 'vitest'

import { stripGitComments } from '../src/edited-message.js'

describe('stripGitComments', () => {
  test.each([
    ['feat: add a flag\n\n# Changes to be committed:\n#\tnew file: a\n', '#', 'feat: add a flag'],
    ['# Intro\n\nfeat: add a flag\r\n\r\nBody.\r\n# End\r\n', '#', 'feat: add a flag\n\nBody.'],
    ['feat: add a flag\n\nSee #12.\n  # indented\n', '#', 'feat: add a flag\n\nSee #12.\n  # indented'],
    ['feat: add a flag\n\n# kept\n; dropped\n', ';', 'feat: add a flag\n\n# kept'],
    ['feat: add a flag\n\n//kept\n// dropped\n', '// ', 'feat: add a flag\n\n//kept'],
    ['\n \n feat: add a flag\n', '#', ' feat: add a flag'],
    ['# only comments\n', '#', '']
  ])('reads %j with %j comments', (message, commentString, expected) => {
    expect(stripGitComments(message, commentString)).toBe(expected)
  })

  const notes = '\n# Please enter the commit message.\n#\n# On branch main\n'

  test.each([
    ['notes', 'feat: add a flag\n\n# authored\n', 'feat: add a flag\n\n# authored'],
    ['notes', '# header\n\nBody.\n# authored\nMore.\n', '# header\n\nBody.\n# authored\nMore.'],
    ['notes', `feat: add a flag\n\n# dropped\nBody.\n${notes}`, 'feat: add a flag\n\nBody.'],
    ['none', `feat: add a flag\n${notes}`, `feat: add a flag\n${notes.trimEnd()}`]
  ] as const)('reads comment lines like Git with %s cleanup: %j', (cleanup, message, expected) => {
    expect(stripGitComments(message, '#', cleanup)).toBe(expected)
  })

  test.each(['#', '//'])('drops the diff below a %j scissors line', commentString => {
    const message = [
      'feat: add a flag',
      '',
      `${commentString} ------------------------ >8 ------------------------`,
      `${commentString} Do not modify or remove the line above.`,
      'diff --git a/a b/a',
      '+added'
    ].join('\n')

    expect(stripGitComments(message, commentString)).toBe('feat: add a flag')
  })
})
