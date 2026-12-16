import type { LumenSearchProvider, LumenSearchResult } from '@santi020k/lumen-astro/search-dialog'

interface SearchSection {
  href: string
  text: string
  title: string
}

const guidePath = '/docs/'
const excerptLead = 40
const excerptLength = 120
let pendingSections: Promise<readonly SearchSection[]> | undefined
const collapse = (value: string | null | undefined): string => (value ?? '').replaceAll(/\s+/gu, ' ').trim()

const readSection = (section: Element): SearchSection | undefined => {
  const heading = section.querySelector('h2[id]')

  if (!heading) return undefined

  const body = section.cloneNode(true) as Element

  body.querySelectorAll('[data-slot="heading-anchor"], button, script, style').forEach(element => {
    element.remove()
  })

  return {
    href: `${guidePath}#${heading.id}`,
    text: collapse(body.textContent),
    title: collapse(heading.textContent)
  }
}

const loadSections = async (): Promise<readonly SearchSection[]> => {
  const response = await fetch(guidePath)

  if (!response.ok) throw new Error(`The guide could not be loaded (${response.status}).`)

  const guide = new DOMParser().parseFromString(await response.text(), 'text/html')

  return [...guide.querySelectorAll('[data-guide-section]')]
    .map(readSection)
    .filter(section => section !== undefined)
}

// The guide itself is the index, so search never drifts from the published text.
const getSections = async (): Promise<readonly SearchSection[]> => {
  pendingSections ??= loadSections()

  try {
    return await pendingSections
  } catch (error) {
    pendingSections = undefined

    throw error
  }
}

const getExcerpt = (text: string, term: string): string => {
  const match = Math.max(0, text.toLowerCase().indexOf(term))
  const roughStart = Math.max(0, match - excerptLead)
  const start = roughStart === 0 ? 0 : text.indexOf(' ', roughStart) + 1
  const roughEnd = start + excerptLength
  const end = roughEnd >= text.length ? text.length : text.lastIndexOf(' ', roughEnd)

  return `${start > 0 ? '… ' : ''}${text.slice(start, end).trim()}${end < text.length ? ' …' : ''}`
}

export const searchGuide: LumenSearchProvider = async (query): Promise<LumenSearchResult[]> => {
  const terms = query.toLowerCase().split(/\s+/u).filter(Boolean)
  const [firstTerm = ''] = terms
  const sections = await getSections()

  const matches = sections.filter(section => {
    const content = `${section.title} ${section.text}`.toLowerCase()

    return terms.every(term => content.includes(term))
  })

  const titleMatches = (section: SearchSection): number => terms.filter(
    term => section.title.toLowerCase().includes(term)
  ).length

  return matches
    .toSorted((first, second) => titleMatches(second) - titleMatches(first))
    .map(section => ({
      description: getExcerpt(section.text, firstTerm),
      href: section.href,
      title: section.title
    }))
}
