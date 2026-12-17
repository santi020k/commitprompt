import { readFile } from 'node:fs/promises'

import { expect, test } from '@playwright/test'

import { rasters, vectors } from '../scripts/brand.mjs'

const asset = (file: string) => new URL(`../../../${file}`, import.meta.url)

for (const [file, svg] of Object.entries(vectors)) {
  test(`${file} matches the brand source`, async () => {
    expect(await readFile(asset(file), 'utf8')).toBe(svg)
  })
}

for (const { file, size } of rasters) {
  test(`${file} has the expected dimensions`, async () => {
    const png = await readFile(asset(file))

    // The first PNG chunk (IHDR) contains the big-endian width and height.
    expect(png.toString('ascii', 12, 16)).toBe('IHDR')

    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([size, size])
  })
}

test('every web manifest icon is served', async ({ page, request }) => {
  await page.goto('/')

  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = (await (await request.get(href ?? '')).json()) as { icons: { src: string }[] }

  expect(manifest.icons.length).toBeGreaterThan(0)

  for (const { src } of manifest.icons) {
    expect((await request.get(src)).ok(), `${src} should be served`).toBe(true)
  }
})
