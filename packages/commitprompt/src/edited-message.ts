const SCISSORS = '------------------------ >8 ------------------------'

/**
 * When Git drops the comment lines of a message file: always, never, or only
 * when the file ends with the notes that Git writes for an editor.
 */
export type CommentCleanup = 'all' | 'none' | 'notes'

/**
 * Git separates the paragraphs of its notes with a bare comment prefix in every
 * language, which tells them apart from comment lines that the author wrote.
 */
const endsWithGitNotes = (lines: readonly string[], commentString: string): boolean => {
  const lastContentIndex = lines.findLastIndex(
    line => line.trim() !== '' && !line.startsWith(commentString)
  )

  return lines.slice(lastContentIndex + 1).includes(commentString)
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
  const allLines = message.split(/\r?\n/u)
  const scissorsIndex = allLines.indexOf(`${commentString} ${SCISSORS}`)
  const lines = scissorsIndex === -1 ? allLines : allLines.slice(0, scissorsIndex)

  const dropsComments = cleanup === 'all' ||
    (cleanup === 'notes' && endsWithGitNotes(lines, commentString))

  const kept = dropsComments ? lines.filter(line => !line.startsWith(commentString)) : lines

  return kept.join('\n').replace(/^\s*\n/u, '').trimEnd()
}
