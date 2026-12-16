export const repositoryUrl = 'https://github.com/santi020k/commitprompt'

export const installItems = [
  {
    code: 'pnpm add --save-dev @santi020k/commitprompt',
    label: 'pnpm',
    language: 'shell',
    value: 'pnpm'
  },
  {
    code: 'npm install --save-dev @santi020k/commitprompt',
    label: 'npm',
    language: 'shell',
    value: 'npm'
  },
  {
    code: 'yarn add --dev @santi020k/commitprompt',
    label: 'Yarn',
    language: 'shell',
    value: 'yarn'
  }
] as const
