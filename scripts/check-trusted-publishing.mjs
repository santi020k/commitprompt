import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const registry = 'https://registry.npmjs.org'

/**
 * Performs the token exchange that `npm publish` uses, without publishing.
 * npm only reports a failed exchange as a misleading 404 on the final upload.
 */
export const checkTrustedPublishing = async ({ packageName, environment, request = fetch }) => {
  const { ACTIONS_ID_TOKEN_REQUEST_URL: url, ACTIONS_ID_TOKEN_REQUEST_TOKEN: requestToken } = environment

  if (!url || !requestToken) {
    throw new Error('GitHub OIDC is unavailable. Run this in a job with the id-token: write permission.')
  }

  const identityUrl = new URL(url)

  identityUrl.searchParams.set('audience', `npm:${new URL(registry).hostname}`)

  const identity = await request(identityUrl.href, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${requestToken}` },
    signal: AbortSignal.timeout(30_000)
  })

  if (!identity.ok) throw new Error(`GitHub refused to issue an OIDC token (HTTP ${identity.status}).`)

  const { value } = await identity.json()

  if (!value) throw new Error('GitHub returned an empty OIDC token.')

  const escapedName = packageName.replaceAll('/', '%2f')

  const exchange = await request(`${registry}/-/npm/v1/oidc/token/exchange/package/${escapedName}`, {
    method: 'POST',
    headers: { Accept: 'application/json', Authorization: `Bearer ${value}` },
    signal: AbortSignal.timeout(30_000)
  })

  if (!exchange.ok) {
    throw new Error(
      `npm rejected the trusted publisher for ${packageName} (HTTP ${exchange.status}). ` +
        'Check the repository, release.yml workflow, and release environment in the npm package settings.'
    )
  }

  const { token } = await exchange.json()

  if (!token) throw new Error(`npm returned no publishing token for ${packageName}.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { name } = JSON.parse(readFileSync(new URL('../packages/commitprompt/package.json', import.meta.url), 'utf8'))

  try {
    await checkTrustedPublishing({ packageName: name, environment: process.env })

    console.log(`npm accepts this workflow as a trusted publisher for ${name}.`)
  } catch (error) {
    console.error(`::error::${error instanceof Error ? error.message : String(error)}`)

    process.exitCode = 1
  }
}
