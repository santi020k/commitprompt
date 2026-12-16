const SCISSORS = '------------------------ >8 ------------------------'

/**
 * The comment lines that Git drops from a message file: every one after an
 * editor closes, only its own trailing notes when no editor opened, or none.
 */
export type CommentCleanup = 'all' | 'none' | 'trailing'

const dropTrailingComments = (
  lines: readonly string[],
  isComment: (line: string) => boolean
): string[] => {
  const lastContentIndex = lines.findLastIndex(line => line.trim() !== '' && !isComment(line))

  return lines.slice(0, lastContentIndex + 1)
}

/**
 * Reads a message file the way Git does: its comment lines and everything below
 * the scissors line never reach the commit. The header keeps its indentation,
 * because Git keeps it too.
 */
export const stripGitComments = (
  message: string,
  commentString: string,
  cleanup: CommentCleanup = 'all'
): string => {
  const isComment = (line: string): boolean => line.startsWith(commentString)
  const allLines = message.split(/\r?\n/u)
  const scissorsIndex = allLines.indexOf(`${commentString} ${SCISSORS}`)
  let lines = scissorsIndex === -1 ? allLines : allLines.slice(0, scissorsIndex)

  if (cleanup === 'all') lines = lines.filter(line => !isComment(line))

  if (cleanup === 'trailing') lines = dropTrailingComments(lines, isComment)

  return lines.join('\n').replace(/^\s*\n/u, '').trimEnd()
}
