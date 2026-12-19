<p align="center">
  <a href="README.md">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/assets/readme/hero-dark.svg">
      <img src="docs/assets/readme/hero-light.svg" alt="Commitprompt — Write the commit. Not the syntax." width="1200" height="360">
    </picture>
  </a>
</p>

<h1 align="center">Commitprompt</h1>

<p align="center">Write the commit. Not the syntax.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@santi020k/commitprompt"><img src="https://img.shields.io/npm/v/@santi020k/commitprompt.svg?style=flat-square&amp;color=877006" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="license"></a>
  <a href="https://www.npmjs.com/package/@santi020k/commitprompt"><img src="https://img.shields.io/npm/dm/@santi020k/commitprompt.svg?style=flat-square" alt="npm downloads"></a>
  <a href="https://github.com/santi020k/commitprompt/actions/workflows/ci.yml"><img src="https://github.com/santi020k/commitprompt/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/santi020k/commitprompt/actions/workflows/codeql.yml"><img src="https://github.com/santi020k/commitprompt/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
</p>

[Documentation](https://commitprompt.santi020k.com) ·
[npm](https://www.npmjs.com/package/@santi020k/commitprompt) ·
[Package guide](packages/commitprompt/README.md) ·
[Releases](https://github.com/santi020k/commitprompt/releases) ·
[Issues](https://github.com/santi020k/commitprompt/issues) ·
[Contributing](CONTRIBUTING.md)

Commitprompt is a focused, package-manager-neutral prompt for Conventional
Commits. It checks staged changes, guides the author through the message,
validates with included Commitlint rules or the repository's own configuration,
previews the result, and commits only after confirmation.

**Explore:** [Install](#install) · [Editor AI](#editor-ai) · [Repository](#repository) · [Development](#development)

## Install

```sh
pnpm add --save-dev @santi020k/commitprompt
npm install --save-dev @santi020k/commitprompt
yarn add --dev @santi020k/commitprompt
```

```json
{
  "scripts": {
    "commit": "commitprompt"
  }
}
```

Then stage your intended changes and run `pnpm commit`, `npm run commit`, or
`yarn commit`. Commitprompt supplies Conventional Commits rules by default and
honors the repository's Commitlint configuration when one is present.

Commitlint rules—including disabled length limits, custom types, parser
presets, plugins, and ignores—are covered in the
[package documentation](packages/commitprompt/README.md#repository-rules).
The same guide explains the current
[Git hook boundary](packages/commitprompt/README.md#git-hooks) and
[AI integration API](packages/commitprompt/README.md#automation-and-ai-tools).

[Quality](https://quality.santi020k.com) is the recommended way to run the
commit hook. If a repository only needs to check messages, or does not use
Node.js, use `quality commit check` from Quality 4 or newer on its own. See
[how to set it up and when to use each tool](packages/commitprompt/README.md#recommended-quality).

AI agents can discover repository types and scopes, format structured input,
validate a message, and create an explicitly authorized commit without driving
the interactive prompt. See the packaged
[AI agent guide](packages/commitprompt/AI.md).

## Editor AI

Run `commitprompt setup zed` or `commitprompt setup vscode` to configure the
editor's native commit-message generator for Conventional Commits across every
project.

## Repository

| Workspace                                        | Purpose                                      | Destination                                                                                                     |
| ------------------------------------------------ | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| [`packages/commitprompt`](packages/commitprompt) | Public CLI and programmatic API              | [npm](https://www.npmjs.com/package/@santi020k/commitprompt) · [Package guide](packages/commitprompt/README.md) |
| [`apps/docs`](apps/docs)                         | Astro documentation website built with Lumen | [Documentation](https://commitprompt.santi020k.com)                                                             |

## Development

```sh
pnpm install
pnpm run dev
pnpm run validate
```

User-visible package changes require a change file, which
[Quality](https://quality.santi020k.com/releases/) turns into the next version and changelog:

```sh
pnpm changeset
```

## Find your next step

| Resource                                                     | Use it for                                              |
| ------------------------------------------------------------ | ------------------------------------------------------- |
| [`@santi020k/commitprompt`](packages/commitprompt/README.md) | Focused installation and usage reference.               |
| [Contributing](CONTRIBUTING.md)                              | Contributor setup and validation workflow.              |
| [Security policy](SECURITY.md)                               | Private vulnerability reporting and support boundaries. |

## License

MIT
