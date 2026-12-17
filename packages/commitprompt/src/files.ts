import { randomUUID } from 'node:crypto'
import { access, lstat, mkdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import process from 'node:process'

const hasErrorCode = (error: unknown, code: string): boolean =>
  error instanceof Error && 'code' in error && error.code === code

const isMissingFileError = (error: unknown): boolean => hasErrorCode(error, 'ENOENT')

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

export const readOptionalFile = async (path: string): Promise<string | undefined> => {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if (isMissingFileError(error)) return undefined

    throw error
  }
}

export const writeFileAtomically = async (path: string, source: string): Promise<void> => {
  let writePath = path

  try {
    if ((await lstat(path)).isSymbolicLink()) {
      writePath = await realpath(path)
    }
  } catch (error) {
    if (!isMissingFileError(error)) throw error
  }

  const directory = dirname(writePath)

  const temporaryName = `.${basename(writePath)}.${process.pid}.${randomUUID()}.tmp`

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

/** Runs an action while holding a lock file, and fails when another process holds it. */
export const withLockFile = async (path: string, action: () => Promise<void>): Promise<void> => {
  try {
    await writeFile(path, `${process.pid}\n`, { flag: 'wx' })
  } catch (error) {
    if (!hasErrorCode(error, 'EEXIST')) throw error

    const owner = (await readOptionalFile(path))?.trim()
    const holder = owner ? `Another setup (process ${owner})` : 'Another setup'

    throw new Error(`${holder} is writing this project. If it is not running, delete ${path} and retry.`, {
      cause: error
    })
  }

  try {
    await action()
  } finally {
    await rm(path, { force: true })
  }
}
