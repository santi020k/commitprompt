# Commitprompt next-release improvements

This document records the v1 adoption findings, what is implemented for the
next release, and the remaining work that should guide a later iteration.

## Implemented for the next release

### Valid VS Code JSONC

- VS Code settings accept comments and trailing commas at every nesting level.
- Existing formatting, comments, custom instructions, and model preferences are
  preserved.
- Realistic exported settings and repeat-run idempotency are covered by tests.

### Repository setup

`commitprompt setup project` now:

- detects npm, pnpm, or Yarn from repository metadata and lockfiles;
- adds the Commitprompt development dependency and a `quality.yml` hook step;
- respects pnpm workspace catalogs;
- sets the neutral `commitprompt` package script;
- installs the canonical `commit-msg` validation hook while preserving
  unrelated hook commands;
- reports the detected package manager so the user can update the dependency
  installation and lockfile explicitly;
- writes guarded AGENTS.md and GitHub Copilot instructions;
- installs reusable Commitprompt skills for common agent layouts;
- reports obsolete Commitizen, Czg, and custom prompt configuration without
  deleting it.

The command supports independent `--only` actions, `--check`, `--dry-run`,
`--json`, and `--cwd`.

### Repository-aware editor instructions

`commitprompt setup editors` writes tracked VS Code and Zed workspace settings
using the repository's configured types and scopes. It preserves user-authored
instructions, never writes machine-specific model preferences, and supports
editor selection plus check, preview, JSON, and alternate-working-directory
modes.

### Hook diagnostics and AI assets

- Invalid hooks explicitly state that the commit was blocked, list violated
  rules, and provide a correction-and-retry workflow.
- npm, pnpm, and Yarn hook examples use the same canonical validation command.
- The quality hook configuration is idempotent and preserves unrelated steps.
- Versioned AGENTS.md, GitHub Copilot, and agent-skill templates ship from one
  canonical source.
- The instructions require repository and diff inspection, type and scope
  discovery, structured formatting, exact validation, explicit authorization,
  and normal Git hooks.

### Release verification

The consumer smoke test installs the artifact with npm, pnpm, and Yarn and
checks:

1. the interactive binary;
2. `types`, `scopes`, `instructions`, `format`, and `validate`;
3. realistic VS Code and Zed JSONC;
4. project and editor setup idempotency;
5. generated hook enforcement;
6. published templates, declaration maps, and source maps.

Published-package verification also checks the npm `latest` dist-tag and runs
the same consumer workflow against the registry artifact.

### Warning-free minimal consumers

Commitprompt now loads Commitlint configuration without
`cosmiconfig-typescript-loader`. JavaScript, JSON, YAML, extends, plugins,
parser presets, asynchronous rules, and native Node.js TypeScript configuration
remain supported. Minimal consumers no longer need TypeScript or
`@types/node`. Packed npm, pnpm, and Yarn consumers load and enforce a native
TypeScript configuration while verifying that neither package was installed.
The Commitlint lint engine is bundled with generated third-party license
notices, avoiding the upstream `es-toolkit` manifest warning in Yarn Classic.
The packed verifier rejects every npm, pnpm, or Yarn installer warning rather
than suppressing output.

## Candidates for the following release

- Add an explicitly confirmed cleanup mode for obsolete Commitizen/Czg
  dependencies and configuration.
- Check the subject and header length while the author is still typing answers.
- Support `--amend` and `--signoff` in the interactive prompt.
- Suggest a scope or issue reference from staged paths and the branch name.
- Let the author choose several scopes when the repository allows them.
- Add a setup report format suitable for pull-request annotations.
- Explore editor-native validation feedback so generated messages can be
  corrected before Git invokes the authoritative hook.
- Report changes to the bundled lint engine's dependency, license, and byte-size
  inventory during dependency upgrades.
- Describe pull requests with `pr context`, `pr format`, and `pr validate`, the
  commit workflow applied to the repository's pull request template. See the
  [sketch](docs/pull-request-commands.md).
