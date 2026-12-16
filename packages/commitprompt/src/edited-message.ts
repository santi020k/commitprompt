const SCISSORS = '------------------------ >8 ------------------------'

/**
 * Reads a message file the way Git does after an editor closes: comment lines
 * and everything below the scissors line never reach the commit.
 */
export const stripGitComments = (
  message: string,
  commentString: string
): string => {
  const lines = message.split(/\r?\n/u)
  const scissorsIndex = lines.indexOf(`${commentString} ${SCISSORS}`)

  return (scissorsIndex === -1 ? lines : lines.slice(0, scissorsIndex))
    .filter(line => !line.startsWith(commentString))
    .join('\n')
    .trim()
}
