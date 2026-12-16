import assert from 'node:assert/strict'
import { test } from 'node:test'

import { checkTrustedPublishing } from './check-trusted-publishing.mjs'

const packageName = '@santi020k/commitprompt'

const environment = {
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://oidc.example.test/token?api-version=2.0',
  ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'request-token'
}

const respondWith = (...responses) => {
  const calls = []

  const request = (url, options) => {
    calls.push({ url, options })

    const [status, body] = responses[calls.length - 1]

    return Promise.resolve(Response.json(body, { status }))
  }

  return { calls, request }
}

test('exchanges the GitHub identity for this package only', async () => {
  const { calls, request } = respondWith([200, { value: 'identity' }], [201, { token: 'short-lived' }])

  await checkTrustedPublishing({ packageName, environment, request })

  const identityUrl = new URL(calls[0].url)

  assert.equal(identityUrl.searchParams.get('audience'), 'npm:registry.npmjs.org')

  assert.equal(identityUrl.searchParams.get('api-version'), '2.0')

  assert.equal(calls[0].options.headers.Authorization, 'Bearer request-token')

  assert.equal(
    calls[1].url,
    'https://registry.npmjs.org/-/npm/v1/oidc/token/exchange/package/@santi020k%2fcommitprompt'
  )

  assert.equal(calls[1].options.method, 'POST')

  assert.equal(calls[1].options.headers.Authorization, 'Bearer identity')
})

test('fails before any request when GitHub OIDC is unavailable', async () => {
  const { calls, request } = respondWith()

  await assert.rejects(checkTrustedPublishing({ packageName, environment: {}, request }), /id-token: write/u)

  assert.equal(calls.length, 0)
})

test('explains missing identities and rejected publishers', async () => {
  const scenarios = [
    [[[403, {}]], /GitHub refused.*403/u],
    [[[200, {}]], /empty OIDC token/u],
    [
      [
        [200, { value: 'identity' }],
        [404, {}]
      ],
      /npm rejected.*404.*release\.yml/u
    ],
    [
      [
        [200, { value: 'identity' }],
        [201, {}]
      ],
      /no publishing token/u
    ]
  ]

  for (const [responses, expected] of scenarios) {
    const { request } = respondWith(...responses)

    await assert.rejects(checkTrustedPublishing({ packageName, environment, request }), expected)
  }
})
