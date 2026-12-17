const SCISSORS = '------------------------ >8 ------------------------'

/** The values of `commit.cleanup` that keep comment lines. */
const KEEPING_MODES: ReadonlySet<string> = new Set(['scissors', 'verbatim', 'whitespace'])

/** What decides how Git cleans the message file that a hook receives. */
export interface GitCleanup {
  commentString: string
  /** Git reported that no editor opens. A caller can set the same value itself. */
  editorSkipped: boolean
  /** Reads the first line of `git status`, such as "On branch main". */
  getStatusHeading: () => string | undefined
  /** The configured `commit.cleanup` value. */
  mode: string
}

/** The first line of each change in a diff, also for merges and submodules. */
const DIFF_HEADER =
  /^(?:diff --(?:git|cc|combined) |Submodule \S.* [\da-f]{7,}\.{2,3}[\da-f]{7,}|Submodule \S.* contains )/u

/**
 * Git follows its scissors line with comment lines that explain it, and then
 * with the diff. Other text there belongs to the author, and Git can keep it.
 */
const isGitScissors = (lines: readonly string[], index: number, commentString: string): boolean => {
  if (lines[index] !== `${commentString} ${SCISSORS}`) return false

  const below = lines.slice(index + 1)
  const diffIndex = below.findIndex(line => !line.startsWith(commentString))

  return diffIndex > 0 && DIFF_HEADER.test(below[diffIndex] ?? '')
}

/**
 * Finds the notes that Git writes for an editor. They repeat the heading of
 * `git status` and run to the end of the message, or sit below Git's scissors line.
 */
const hasGitNotes = (
  lines: readonly string[],
  { commentString, getStatusHeading }: Pick<GitCleanup, 'commentString' | 'getStatusHeading'>
): boolean => {
  // Every version of the notes has a bare prefix line, so most messages skip the status.
  if (!lines.includes(commentString)) return false

  const heading = getStatusHeading()

  if (!heading) return false

  const headingIndex = lines.lastIndexOf(`${commentString} ${heading}`)

  if (headingIndex === -1) return false

  const scissorsIndex = lines.findIndex((_line, index) => isGitScissors(lines, index, commentString))

  if (scissorsIndex !== -1 && scissorsIndex < headingIndex) return true

  return lines
    .slice(headingIndex, scissorsIndex === -1 ? undefined : scissorsIndex)
    .every(line => line.trim() === '' || line.startsWith(commentString))
}

/** Git cuts at the first scissors line in `scissors` mode, and for the `--verbose` diff in every mode. */
const cutAtScissors = (lines: readonly string[], { commentString, mode }: GitCleanup): readonly string[] => {
  const cuts = mode === 'scissors' || lines.some((_line, index) => isGitScissors(lines, index, commentString))
  const scissorsIndex = cuts ? lines.indexOf(`${commentString} ${SCISSORS}`) : -1

  return scissorsIndex === -1 ? lines : lines.slice(0, scissorsIndex)
}

/**
 * Reads a message file the way Git does, without the comment lines and the diff
 * that never reach the commit. The header keeps its indentation, because Git
 * keeps it too.
 */
export const cleanMessageFile = (message: string, cleanup: GitCleanup): string => {
  const { commentString, editorSkipped, mode } = cleanup
  const allLines = message.split(/\r?\n/u)
  const edited = !editorSkipped || hasGitNotes(allLines, cleanup)
  const lines = edited ? cutAtScissors(allLines, cleanup) : allLines
  const dropsComments = mode === 'strip' || (edited && !KEEPING_MODES.has(mode))
  const kept = dropsComments ? lines.filter(line => !line.startsWith(commentString)) : lines

  return kept
    .join('\n')
    .replace(/^\s*\n/u, '')
    .trimEnd()
}
