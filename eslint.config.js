import { defineConfig } from '@santi020k/eslint-config-basic'

export default defineConfig({
  testingFiles: {
    playwright: ['apps/docs/tests/**/*.{ts,tsx}']
  }
}, {
  // Local worktrees hold other checkouts of this repository.
  ignores: ['.claude/worktrees/**']
}, {
  files: ['packages/commitprompt/bin/commitprompt.ts'],
  rules: {
    'n/hashbang': ['error', {
      additionalExecutables: ['bin/commitprompt.ts']
    }]
  }
})
