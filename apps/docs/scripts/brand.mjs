/**
 * Commitprompt brand artwork.
 *
 * The mark is one band of constant weight. It leaves the ring of a commit node at 45 degrees, where
 * the tangent already has the angle of a prompt chevron, so the ring reads as a C and resolves into
 * the prompt. The lettering repeats the band, its 45 degree cuts, and the chevron between the words.
 */
export const colors = {
  cream: '#fffbea',
  gold: '#b07d00',
  ink: '#17140a',
  yellow: '#ffd51f'
}

/** Outlines on a 64 unit grid. The site draws the same shapes in its own colors. */
export const ringPath = 'M38.94 18.56A19 19 0 1 0 38.94 45.44L33.28 39.78A11 11 0 1 1 33.28 24.22Z'
export const promptPath = 'M43.94 18.56L57.37 32L43.94 45.44L38.28 39.78L46.06 32L38.28 24.22Z'

const mark = (ring, prompt) => `<g stroke-linejoin="round" stroke-width="1.2">
    <path fill="${ring}" stroke="${ring}" d="${ringPath}"/>
    <path fill="${prompt}" stroke="${prompt}" d="${promptPath}"/>
  </g>`

const tile = ({ radius = 15, scale = 1 } = {}) => {
  const artwork = mark(colors.yellow, colors.cream)
  const offset = Number((32 - 32 * scale).toFixed(2))

  return `<rect width="64" height="64" rx="${radius}" fill="${colors.ink}"/>
  ${scale === 1 ? artwork : `<g transform="translate(${offset} ${offset}) scale(${scale})">${artwork}</g>`}`
}

const icon =
  options => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 64 64" role="img" aria-label="Commitprompt">
  ${tile(options)}
</svg>
`

// Letters share a 9 unit stroke, a 32 unit x-height, and a baseline at y = 32.
const round = 'M16 0A16 16 0 1 0 16 32A16 16 0 1 0 16 0Z'

const glyphs = {
  c: 'M27.31 4.69A16 16 0 1 0 27.31 27.31',
  i: 'M0 -4.5V36.5',
  m: 'M0 -4.5V36.5M0 10A9.75 9.75 0 0 1 19.5 10V36.5M19.5 10A9.75 9.75 0 0 1 39 10V36.5',
  o: round,
  p: `M0 -4.5V50${round}`,
  r: 'M0 -4.5V36.5M0 15Q0 0 15 0H16.5',
  t: 'M7 -15V23.5Q7 32 15.5 32H20.5M-1 0H20.5'
}

const placements = [
  ['c', 4.5],
  ['o', 43.8],
  ['m', 92.3],
  ['m', 150.8],
  ['i', 209.3],
  ['t', 222.8],
  ['p', 290.3],
  ['r', 338.8],
  ['o', 364.3],
  ['m', 412.8],
  ['p', 471.3],
  ['t', 514.3]
]

const letteringViewBox = '0 -21 535 71'

const lettering = (ink, prompt) => {
  const letters = placements.map(([letter, x]) => `<path transform="translate(${x} 0)" d="${glyphs[letter]}"/>`)

  return `<g fill="none" stroke="${ink}" stroke-width="9">
    ${letters.join('\n    ')}
    <path transform="translate(257 0)" stroke="${prompt}" d="M0 2.5L13.5 16L0 29.5"/>
  </g>
  <circle cx="209.3" cy="-14.5" r="5.6" fill="${ink}"/>`
}

// Pages inline this file, so the colors follow the surrounding theme.
const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${letteringViewBox}" fill="none">
  ${lettering('currentColor', 'var(--wordmark-prompt, currentColor)')}
</svg>
`

const logo = `<svg xmlns="http://www.w3.org/2000/svg" width="832" height="128" viewBox="0 0 416 64" role="img" aria-label="Commitprompt">
  <style>
    .lettering { color: ${colors.ink}; --prompt: ${colors.gold} }
    @media (prefers-color-scheme: dark) {
      .lettering { color: ${colors.cream}; --prompt: ${colors.yellow} }
    }
  </style>
  ${tile()}
  <g class="lettering" transform="translate(82 22) scale(.62)">
  ${lettering('currentColor', 'var(--prompt)')}
  </g>
</svg>
`

const themes = {
  dark: { background: colors.ink, prompt: colors.yellow, ring: colors.yellow, text: colors.cream, tip: colors.cream },
  light: { background: colors.yellow, prompt: colors.cream, ring: colors.ink, text: colors.ink, tip: colors.cream }
}

const banner = ({ background, prompt, ring, text, tip }, { height, letters, markScale, tagline }) => {
  const markY = height / 2 - 32 * markScale
  const echoes = [1, 2, 3].map(
    step =>
      `<path opacity="${[0.4, 0.2, 0.09][step - 1]}" transform="translate(${step * 15} 0)" fill="${tip}" stroke="${tip}" stroke-linejoin="round" stroke-width="1.2" d="${promptPath}"/>`
  )

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}" viewBox="0 0 1200 ${height}" role="img" aria-label="Commitprompt — Write the commit. Not the syntax.">
  <defs><clipPath id="edges"><rect width="1200" height="${height}" rx="24"/></clipPath></defs>
  <g clip-path="url(#edges)">
    <rect width="1200" height="${height}" fill="${background}"/>
    <g transform="translate(72 ${letters.y}) scale(${letters.scale})">
    ${lettering(text, prompt)}
    </g>
    <text x="72" y="${tagline.y}" fill="${text}" font-family="Arial, sans-serif" font-size="${tagline.size}" letter-spacing="-.3">Write the commit. Not the syntax.</text>
    <g transform="translate(790 ${markY}) scale(${markScale})">
      ${mark(ring, tip)}
      ${echoes.join('\n      ')}
    </g>
  </g>
</svg>
`
}

const hero = {
  height: 360,
  letters: { scale: 1.2, y: 136 },
  markScale: 4.1,
  tagline: { size: 31, y: 260 }
}

const workspace = {
  height: 220,
  letters: { scale: 0.82, y: 78 },
  markScale: 2.9,
  tagline: { size: 24, y: 164 }
}

/** Vector files, relative to the repository root. */
export const vectors = {
  'apps/docs/public/favicon.svg': icon(),
  'apps/docs/public/icon.svg': icon(),
  'apps/docs/public/logo.svg': logo,
  'apps/docs/src/assets/wordmark.svg': wordmark,
  'docs/assets/readme/hero-dark.svg': banner(themes.dark, hero),
  'docs/assets/readme/hero-light.svg': banner(themes.light, hero),
  'docs/assets/readme/workspace-dark.svg': banner(themes.dark, workspace),
  'docs/assets/readme/workspace-light.svg': banner(themes.light, workspace)
}

/** Raster icons, relative to the repository root. Apple and Android apply their own masks. */
export const rasters = [
  { file: 'apps/docs/public/apple-touch-icon.png', size: 180, source: icon({ radius: 0, scale: 0.92 }) },
  { file: 'apps/docs/public/icon-192.png', size: 192, source: icon() },
  { file: 'apps/docs/public/icon-512.png', size: 512, source: icon() },
  { file: 'apps/docs/public/icon-maskable-512.png', size: 512, source: icon({ radius: 0, scale: 0.84 }) }
]
