const SCISSORS = '------------------------ >8 ------------------------'

/** Whether Git drops the comment lines of a message file or keeps them. */
export type CommentCleanup = 'all' | 'none'

/**
 * Reads a message file the way Git does: its comment lines and everything below
 * the scissors line never reach the commit. The header keeps its indentation,
 * because Git keeps it too.
 */
export const stripGitComments = (message: string, commentString: string, cleanup: CommentCleanup = 'all'): string => {
  const allLines = message.split(/\r?\n/u)
  const scissorsIndex = allLines.indexOf(`${commentString} ${SCISSORS}`)
  const lines = scissorsIndex === -1 ? allLines : allLines.slice(0, scissorsIndex)
  const kept = cleanup === 'all' ? lines.filter(line => !line.startsWith(commentString)) : lines

  return kept
    .join('\n')
    .replace(/^\s*\n/u, '')
    .trimEnd()
}
