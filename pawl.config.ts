import { definePolicy } from '@santi020k/pawl'

export default definePolicy({
  extends: '@santi020k/pawl-policy',
  engine: 'biome',
  formatter: 'biome',
  ignore: [
    // `generate:og` writes these records.
    'apps/docs/.og-cache.json',
    'apps/docs/public/og/manifest.json',
    // `generate:brand` writes the wordmark, and the pages hide it from assistive technology.
    'apps/docs/src/assets/wordmark.svg',
    // Setup generates these instructions, and the tests compare them byte for byte.
    'packages/commitprompt/templates/**',
    // The editor settings fixture needs its trailing commas.
    'packages/commitprompt/tests/fixtures/**'
  ],
  biomeOptions: {
    'vitest/consistent-test-it': { function: 'test', withinDescribe: 'test' }
  },
  overrides: [
    {
      // Biome cannot resolve Astro's virtual modules or .astro default exports; `astro check` does.
      files: ['apps/docs/**/*.astro'],
      rules: { 'import/no-unresolved': 'off' }
    },
    {
      // Prompts, file writes and upward directory searches depend on the previous step.
      files: [
        'packages/commitprompt/src/cli.ts',
        'packages/commitprompt/src/configuration/extends.ts',
        'packages/commitprompt/src/configuration/plugins.ts',
        'packages/commitprompt/src/package-metadata.ts',
        'packages/commitprompt/src/project.ts',
        'packages/commitprompt/src/project/instruction-files.ts',
        'packages/commitprompt/src/project/root.ts',
        'packages/commitprompt/src/prompt.ts',
        'packages/commitprompt/src/workspace-editor.ts',
        'scripts/docs-artifact.mjs',
        'scripts/verify-published-package.mjs'
      ],
      rules: { 'no-await-in-loop': 'off' }
    },
    {
      // Each case reuses one page or fixture, so the cases run in order.
      files: ['apps/docs/tests/**', 'packages/commitprompt/tests/project.test.ts', 'scripts/*test.mjs'],
      rules: { 'no-await-in-loop': 'off' }
    },
    {
      // These run directly with Node.js in CI, never as cached Turbo tasks.
      files: ['scripts/**'],
      rules: { 'turbo/no-undeclared-env-vars': 'off' }
    },
    {
      // Untyped scripts read JSON, which is always `any` here.
      files: ['scripts/**/*.mjs'],
      rules: { '@typescript-eslint/no-unsafe-return': 'off' }
    },
    {
      // The template literals belong to the programs that this script passes to `node --eval`.
      files: ['scripts/check-packed-install.mjs'],
      rules: { 'biome:suspicious/noTemplateCurlyInString': 'off' }
    }
  ]
})
