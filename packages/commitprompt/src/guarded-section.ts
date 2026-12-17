interface GuardedSectionRange {
  end: number
  start: number
}

const hasRepeatedMarker = (source: string, marker: string): boolean =>
  source.indexOf(marker) !== source.lastIndexOf(marker)

/** Locates a managed section, rejecting incomplete, reversed, or repeated markers. */
export const findGuardedSection = (
  source: string,
  startMarker: string,
  endMarker: string,
  errorMessage: string
): GuardedSectionRange | undefined => {
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker)

  if (
    (start === -1) !== (end === -1) ||
    end < start ||
    hasRepeatedMarker(source, startMarker) ||
    hasRepeatedMarker(source, endMarker)
  ) {
    throw new Error(errorMessage)
  }

  return start === -1 ? undefined : { end: end + endMarker.length, start }
}

export const replaceGuardedSection = (
  source: string | undefined,
  section: string,
  startMarker: string,
  endMarker: string
): string => {
  if (source === undefined || source.trim().length === 0) return `${section}\n`

  const range = findGuardedSection(
    source,
    startMarker,
    endMarker,
    `Cannot update an incomplete guarded section: ${startMarker}`
  )

  return range === undefined
    ? `${source.trimEnd()}\n\n${section}\n`
    : `${source.slice(0, range.start)}${section}${source.slice(range.end)}`
}
