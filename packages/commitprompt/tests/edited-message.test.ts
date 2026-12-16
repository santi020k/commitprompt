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

  test.each([
    ['trailing', '# header\n\nBody.\n# kept\nMore.'],
    ['none', '# header\n\nBody.\n# kept\nMore.\n\n# Please enter the commit message.\n#']
  ] as const)('keeps authored comment lines with %s cleanup', (cleanup, expected) => {
    const message = '# header\n\nBody.\n# kept\nMore.\n\n# Please enter the commit message.\n#\n'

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
