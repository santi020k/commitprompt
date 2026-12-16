<p align="center">
  <a href="../../README.md">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="../../docs/assets/readme/workspace-dark.svg">
      <img src="../../docs/assets/readme/workspace-light.svg" alt="Commitprompt — Write the commit. Not the syntax." width="1200" height="220">
    </picture>
  </a>
</p>

<h1 align="center">Documentation</h1>

<p align="center">
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-13967e?style=flat-square" alt="License: MIT"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/built_with-Astro-877006?style=flat-square" alt="Built With: Astro"></a>
</p>

<p align="center">
  <a href="../../README.md">Project overview</a> ·
  <a href="package.json">Package manifest</a> ·
  <a href="#resources">Resources</a>
</p>

**On this page:** [Purpose](#purpose) · [Source map](#source-map) · [Verify documentation](#verify-documentation) · [Workspace commands](#workspace-commands) · [Resources](#resources)

Installation, commit rules, and automation examples for Commitprompt.

## Purpose

This Astro and Lumen site documents the CLI and programmatic API. Keep examples aligned with
the [package guide](../../packages/commitprompt/README.md), where command behavior is documented.

## Source map

| Area                             | Responsibility                                      |
| -------------------------------- | --------------------------------------------------- |
| [src/pages](src/pages)           | Landing page and documentation.                     |
| [src/layouts](src/layouts)       | Shared page shell and metadata.                     |
| [src/components](src/components) | Brand mark and live commit composer.                |
| [src/lib](src/lib)               | Commit preview, guide search, and metadata helpers. |
| [src/styles](src/styles)         | Semantic tokens and page styles.                    |
| [scripts](scripts)               | Brand and social image generation.                  |
| [tests](tests)                   | Browser and accessibility checks.                   |

## Verify documentation

Run the workspace type check and build after editing Astro pages. Use `test:a11y` for rendered
interaction changes. README-only edits do not regenerate social images.

## Brand artwork

The logo is a commit ring that resolves into a prompt chevron, so it reads as a C followed by a
prompt. Edit its shapes, lettering, and colors only in [scripts/brand.mjs](scripts/brand.mjs). Then
run `generate:brand` to rebuild the icons, logo, and README banners, and `generate:og:force` to
rebuild the social cards. A browser test fails when a committed file no longer matches that source.

Use the ink tile (`#17140a`) for icons. The ring is yellow (`#ffd51f`) and the chevron is cream
(`#fffbea`). Keep the slots between the ring and the chevron open at every size.

## Workspace commands

Run from the repository root after its documented setup. Use the Node.js and pnpm versions
declared in the root [package.json](../../package.json).

| Task                            | Command                                              |
| ------------------------------- | ---------------------------------------------------- |
| Start local development         | `pnpm --filter commitprompt-docs run dev`            |
| Build or compile this workspace | `pnpm --filter commitprompt-docs run build`          |
| Regenerate brand artwork        | `pnpm --filter commitprompt-docs run generate:brand` |
| Lint this workspace             | `pnpm --filter commitprompt-docs run lint`           |
| Check types                     | `pnpm --filter commitprompt-docs run typecheck`      |
| Run workspace tests             | `pnpm --filter commitprompt-docs run test`           |

## Resources

[Project overview](../../README.md) · [Contributing](../../CONTRIBUTING.md) · [License](../../LICENSE)
