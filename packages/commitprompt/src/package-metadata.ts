import { fileURLToPath } from 'node:url'

import { readOptionalFile } from './files.js'
import { isRecord } from './guards.js'

// Compiled modules live in dist/src, while tests load them directly from src.
const MANIFEST_CANDIDATES = [
  new URL('../../package.json', import.meta.url),
  new URL('../package.json', import.meta.url)
]

export const getInstalledPackageVersion = async (): Promise<string> => {
  for (const candidate of MANIFEST_CANDIDATES) {
    const source = await readOptionalFile(fileURLToPath(candidate))

    if (source === undefined) continue

    const metadata: unknown = JSON.parse(source)

    if (isRecord(metadata) && typeof metadata.version === 'string') {
      return metadata.version
    }
  }

  throw new Error('Could not determine the installed Commitprompt version.')
}
