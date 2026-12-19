// npm can list a new version within two minutes but serve its download only after six.
// Each wait grows by the initial delay, so these defaults retry for ten minutes.
const DEFAULT_ATTEMPTS = 16
const DEFAULT_INITIAL_DELAY_MS = 5_000
const MAX_TIMER_DELAY_MS = 2_147_483_647

export const resolveVerificationAttempts = rawValue => {
  if (rawValue === undefined) return DEFAULT_ATTEMPTS

  const attempts = Number(rawValue)

  if (!Number.isSafeInteger(attempts) || attempts < 1) {
    throw new Error(`NPM_VERIFY_ATTEMPTS must be a positive integer, received ${JSON.stringify(rawValue)}.`)
  }

  return attempts
}

export const resolveVerificationInitialDelayMs = (rawValue, attempts = DEFAULT_ATTEMPTS) => {
  const initialDelay = rawValue === undefined ? DEFAULT_INITIAL_DELAY_MS : Number(rawValue)

  if (!Number.isFinite(initialDelay) || initialDelay < 0) {
    throw new Error(`NPM_VERIFY_DELAY_MS must be a nonnegative finite number, received ${JSON.stringify(rawValue)}.`)
  }

  const maximumDelay = initialDelay * Math.max(1, attempts - 1)

  if (maximumDelay > MAX_TIMER_DELAY_MS) {
    throw new Error(
      'NPM_VERIFY_DELAY_MS and NPM_VERIFY_ATTEMPTS must keep every retry ' +
        `delay at or below ${MAX_TIMER_DELAY_MS}ms.`
    )
  }

  return initialDelay
}

/**
 * Reads the value of one `npm view <package> <field> --json` call. npm 12 prints the
 * field as an array with an entry per matching version; npm 11 prints the value itself.
 */
export const parseNpmViewValue = output => {
  const value = JSON.parse(output)

  return Array.isArray(value) && value.length === 1 ? value[0] : value
}
