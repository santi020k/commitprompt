import {
  parse,
  type ParseError,
  printParseErrorCode
} from 'jsonc-parser'

import { readOptionalFile } from './files.js'

export const readSettings = async (settingsPath: string): Promise<string> => await readOptionalFile(settingsPath) ?? '{}\n'

export const parseSettings = (
  source: string,
  editorName: string,
  { allowTrailingComma = false }: { allowTrailingComma?: boolean } = {}
): unknown => {
  const parseErrors: ParseError[] = []
  const settings: unknown = parse(source, parseErrors, { allowTrailingComma })

  if (parseErrors.length > 0) {
    const details = parseErrors
      .map(error => printParseErrorCode(error.error))
      .join(', ')

    throw new Error(`Cannot update invalid ${editorName} settings (${details}).`)
  }

  return settings
}
