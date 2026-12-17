import process from 'node:process'

export const writeError = (message: string): void => {
  process.stderr.write(`${message}\n`)
}

export const writeOutput = (message: string): void => {
  process.stdout.write(`${message}\n`)
}
