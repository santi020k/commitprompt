import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { encodeSvg } from '@santi020k/og/sharp'

import { rasters, vectors } from './brand.mjs'

const root = fileURLToPath(new URL('../../..', import.meta.url))

await Promise.all(Object.entries(vectors).map(([file, svg]) => writeFile(path.join(root, file), svg)))

await Promise.all(
  rasters.map(async ({ file, size, source }) => {
    const outputPath = path.join(root, file)
    const image = await encodeSvg(source, { format: 'png', height: size, outputPath, root, width: size })

    await writeFile(outputPath, image)
  })
)
