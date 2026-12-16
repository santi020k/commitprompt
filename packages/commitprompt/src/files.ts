import { randomUUID } from 'node:crypto'
import {
  access,
  lstat,
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile
} from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import process from 'node:process'

const isMissingFileError = (error: unknown): boolean => error instanceof Error &&
  'code' in error &&
  error.code === 'ENOENT'

export const fileExists = async (path: string): Promise<boolean> => {
  try {
    await access(path)

    return true
  } catch {
    return false
  }
}

export const directoryExists = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}

export const readOptionalFile = async (
  path: string
): Promise<string | undefined> => {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (isMissingFileError(error)) return undefined

    throw error
  }
}

export const writeFileAtomically = async (
  path: string,
  source: string
): Promise<void> => {
  let writePath = path

  try {
    if ((await lstat(path)).isSymbolicLink()) {
      writePath = await realpath(path)
    }
  } catch (error) {
    if (!isMissingFileError(error)) throw error
  }

  const directory = dirname(writePath)

  const temporaryName =
    `.${basename(writePath)}.${process.pid}.${randomUUID()}.tmp`

  const temporaryPath = join(directory, temporaryName)

  await mkdir(directory, { recursive: true })

  let mode: number | undefined

  try {
    mode = (await stat(writePath)).mode
  } catch (error) {
    if (!isMissingFileError(error)) throw error
  }

  try {
    await writeFile(temporaryPath, source, {
      encoding: 'utf8',
      ...(mode === undefined ? {} : { mode })
    })

    await rename(temporaryPath, writePath)
  } finally {
    await rm(temporaryPath, { force: true })
  }
}
