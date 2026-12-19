<p align="center">
  <a href="../../README.md">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="../../docs/assets/readme/workspace-dark.svg">
      <img src="../../docs/assets/readme/workspace-light.svg" alt="Commitprompt — Write the commit. Not the syntax." width="1200" height="220">
    </picture>
  </a>
</p>

<h1 align="center">CLI and API</h1>

<p align="center">
  <a href="https://www.npmjs.com/package/@santi020k/commitprompt"><img src="https://img.shields.io/npm/v/@santi020k/commitprompt?style=flat-square&amp;color=877006" alt="Published npm version"></a>
  <a href="../../LICENSE"><img src="https://img.shields.io/badge/license-MIT-13967e?style=flat-square" alt="License: MIT"></a>
</p>

<p align="center">
  <a href="https://github.com/santi020k/commitprompt/blob/main/README.md">Project overview</a> ·
  <a href="https://github.com/santi020k/commitprompt/blob/main/packages/commitprompt/package.json">Package manifest</a> ·
  <a href="https://github.com/santi020k/commitprompt/blob/main/packages/commitprompt/CHANGELOG.md">Changelog</a> ·
  <a href="#resources">Resources</a>
</p>

<details>
<summary>On this page</summary>

- [Install](#install)
- [Usage](#usage)
- [Editor AI](#editor-ai)
- [Requirements](#requirements)
- [Repository rules](#repository-rules)
- [Migrating an existing prompt](#migrating-an-existing-prompt)
- [Git hooks](#git-hooks)
- [AI instruction assets](#ai-instruction-assets)
- [Automation and AI tools](#automation-and-ai-tools)
- [Programmatic API](#programmatic-api)
- [Upgrading from version 1](#upgrading-from-version-1)
- [License](#license)
- [Resources](#resources)

</details>

A focused, package-manager-neutral prompt for Conventional Commits.

## Install

```sh
pnpm add --save-dev @santi020k/commitprompt
npm install --save-dev @santi020k/commitprompt
yarn add --dev @santi020k/commitprompt
```

Add the command to `package.json`:

```json
{
  "scripts": {
    "commit": "commitprompt"
  }
}
```

Commitprompt loads the consuming repository's Commitlint configuration, checks
that changes are staged, guides the author through a Conventional Commit,
validates the result, previews it, and creates the commit after confirmation.

Commitprompt includes Conventional Commits validation, so a separate Commitlint
configuration is optional. When the repository defines `type-enum` or
`scope-enum`, Commitprompt uses those values in the corresponding prompts.

To configure a repository in one pass, run:

```sh
commitprompt setup project
```

Project setup detects the repository's package manager, updates `package.json`,
configures a `commit-msg` validation hook, and adds guarded Commitprompt
sections to `AGENTS.md` and `.github/copilot-instructions.md`. It reports
obsolete Commitizen, Czg, and prompt configuration without deleting it.

The hook goes where the repository already runs its hooks. When the root has a
`quality.yml` and the repository does not use Husky, setup adds a Commitprompt
step to `quality.yml`; run `quality hooks install` afterward to install its
managed launcher. Otherwise setup configures the Husky `commit-msg` hook; run
the detected package manager's install command afterward to update the lockfile
and install Husky. A `husky` dependency or a hook file in `.husky` counts as
using Husky. Select `--only husky-hook` or `--only quality-hook` to choose explicitly.

For pnpm workspaces with a default catalog, setup adds missing Commitprompt
entries in block or flow syntax and preserves comments and named catalogs.
Catalog-only repairs report `pnpm-workspace.yaml`. Invalid workspace YAML and
repairs to anchored or aliased catalogs are rejected before any files change;
define a separate default catalog to repair those entries. Existing entries
shared through aliases remain unchanged.

Setup configures the workspace root when you run it inside a package that the
pnpm, npm, or Yarn workspace includes, and the nearest package otherwise. The search stays within the
current Git repository. The output starts with the selected project root, and JSON
results report it as `root`.

Use `--dry-run` to preview changes. Use `--check` as a non-writing CI drift gate;
it exits with status 1 when setup is required. Both modes support `--json` and
`--cwd <path>`. Select independent actions with `--only dependency`,
`--only commit-script`, `--only husky-hook`, `--only quality-hook`, `--only agents-instructions`, or
`--only copilot-instructions`. Reusable agent skill files can be selected with
`--only agent-skill` or `--only claude-skill`; pass a comma-separated list to
combine actions. Setup preserves the original `package.json` formatting when
its dependency and commit script already match or those actions are not selected.
When an update is needed, setup retains the manifest’s indentation, line endings,
and trailing newline convention. An already-correct Quality hook is left
byte-for-byte unchanged; updates preserve unrelated step options.
Malformed manifest fields and incomplete, reversed, or duplicate instruction
markers are rejected before setup writes files.

The package also ships the generated templates under `templates/`, and project
setup writes the skill to both `.agents/skills/commitprompt/SKILL.md` and
`.claude/skills/commitprompt/SKILL.md`.

## Usage

Stage the intended changes, then run the package script:

```sh
git add src/
pnpm commit
```

When the staged files point to one scope, Commitprompt offers it as the default
scope answer. With `scope-enum`, a scope is suggested when a staged path segment
or file name matches it; otherwise the workspace package directory is suggested,
such as `core` for `packages/core/src/index.ts`. Paths that name no scope, such
as lockfiles and changesets, are ignored, and changes that span several scopes
get no suggestion. Press Enter to accept it, type another scope, or enter `-` to
clear it.

The body accepts multiple lines. Submit an empty line to finish it. When a
message is invalid, choose to revise it: each question shows your earlier answer.
Press Enter to keep it, type a replacement, or enter `-` to clear an optional
field. If Git or a hook rejects the commit, retry the same message after fixing
the problem, edit the message, or quit.

Run `commitprompt --help` for the command list and `commitprompt <command> --help`
for the options of one command.

## Editor AI

Configure Zed's or VS Code's native Git commit-message generator to use
Commitprompt's Conventional Commit format in every project:

```sh
commitprompt setup zed
commitprompt setup vscode
```

Each command safely updates the editor's global settings and preserves existing
settings, comments, model selection, and custom commit-message instructions.
Running it more than once does not duplicate the Commitprompt instructions.
VS Code uses GitHub Copilot's commit-message generator; both editors continue
to use the model configured by the user. These setup commands provide generation
instructions and do not run Commitlint validation by themselves. GitHub Copilot
must be enabled for VS Code's Source Control generation button to be available.

To create tracked, repository-aware workspace instructions for both editors,
run:

```sh
commitprompt setup editors
```

This reads `type-enum` and `scope-enum`, updates only the Commitprompt guidance
in `.vscode/settings.json` and `.zed/settings.json`, and preserves custom
instructions. Use `--editor vscode` or `--editor zed` to target one editor.
`--dry-run`, `--check`, `--json`, and `--cwd <path>` provide the same preview
and CI drift behavior as project setup. All selected editor settings are checked
before either file is written. Malformed supported settings values or managed
instruction markers stop setup and preserve the existing files.

## Requirements

- Node.js 22.18 or newer
- Git
- At least one staged change

## Repository rules

Add a Commitlint configuration only when the repository needs to extend or
override the included conventional defaults:

```js
export default {
  rules: {
    // 0 disables a rule, 1 warns, and 2 rejects the message.
    'header-max-length': [0],
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
    'type-enum': [2, 'always', ['feat', 'fix', 'release']],
    'scope-enum': [2, 'always', ['cli', 'docs']]
  }
}
```

Commitprompt passes repository parser presets, plugins, ignores, default
ignores, and help URLs to Commitlint. Configured `type-enum` and `scope-enum`
rules also change the choices shown by the prompt. Enter type or scope names
without regard to case; Commitprompt preserves the configured spelling. Valid
menu numbers take precedence over numeric names. Without `scope-enum`, the
scope remains free-form. It is optional unless `scope-empty` is set to
`[2, 'never']`. Type descriptions come from `prompt.questions.type.enum` in the
Commitlint configuration when the repository defines them. Repository rules and `extends` entries take
precedence over the built-in fallback, and undeclared rules are not enforced.
JavaScript, JSON, YAML, and erasable TypeScript configuration files are
supported through Node.js without adding TypeScript to consumer dependencies.
Package configurations support array targets and wildcard subpath exports.
Export targets use file URL decoding, and active import conditions are checked
in their declared order, including nested conditions and null exclusions.
Use `import`, `node`, or `default` conditions instead of a `module`-only export
condition; the legacy top-level `module` field remains supported for packages
without an exports map. An unavailable subpath fails instead of silently
loading the package root.
When a resolved configuration has no `extends`, parser preset, or declared
rules, Commitprompt retains its other settings and supplies the included
Conventional Commits rules so validation never uses an empty rule set by
accident.

## Migrating an existing prompt

When replacing Commitizen, Czg, or a local prompt script:

1. Install Commitprompt and set `"commit": "commitprompt"` in `package.json`.
2. Remove the old prompt package and adapter, such as `commitizen`,
   `cz-conventional-changelog`, or `czg`.
3. Remove the obsolete `config.commitizen` package metadata or local prompt
   script.
4. Keep the repository's Commitlint configuration. Commitprompt loads it
   directly and includes conventional defaults when it is absent.
5. Keep any `commit-msg` hook that enforces messages created outside
   Commitprompt. Keep `pre-commit` and `pre-push` hooks for their existing staged
   file and repository checks.

No package-manager command belongs inside the `commit` script. The neutral
binary works through `pnpm commit`, `npm run commit`, and `yarn commit`.

## Git hooks

`commitprompt setup project` writes a Quality hook step when the repository has a
`quality.yml` and does not use Husky, and the Husky hook otherwise. Select
`--only quality-hook` or `--only husky-hook` to choose one. Both perform the
same validation:

```sh
commitprompt validate --input "$1"
```

The hook validates messages created directly by Git, Zed, or VS Code and blocks
the commit when repository rules fail. Existing unrelated hook commands are
preserved. Like Git, `validate --input` ignores comment lines and the diff that
`git commit --verbose` adds to the message file. Standard input is validated
exactly as sent. A `pre-commit` hook runs before the message exists and is better
suited to staged-file checks.

A hook sees only the message file, not the options passed to `git commit`. This
leaves a few rare cases where validation can differ from what Git stores:

- Text that exactly copies Git's own status notes, or its scissors line and
  diff, is ignored even when Git keeps it in the commit.
- Text below a scissors line that you wrote is checked even when `--verbose`
  makes Git drop it. Remove that text if it blocks the commit.
- A one-time `git commit --cleanup` option has no effect on validation. Set
  `commit.cleanup` in the Git configuration instead.

For npm, the generated step uses Node to import the locally installed scoped
Commitprompt API. Missing dependencies fail locally without registry or cache
fallback. pnpm and Yarn steps invoke their local package binaries.
Equivalent explicit CLI commands after installation are:

```sh
node node_modules/@santi020k/commitprompt/dist/bin/commitprompt.js validate --input "$1"
pnpm exec commitprompt validate --input "$1"
yarn run commitprompt validate --input "$1"
```

### Recommended: Quality

[Quality](https://quality.santi020k.com) is the recommended way to run hooks. It
keeps them in `quality.yml`, works with every language, and runs the same checks
locally and in CI. Setup adds Commitprompt to it when `quality.yml` exists and
the repository does not use Husky, and `--only quality-hook` adds it explicitly.

Quality 4 and newer can also check messages without Node.js, with
`quality commit check`. Choose the tool by what the repository needs:

| What you need                                                                | Use                                          |
| ---------------------------------------------------------------------------- | -------------------------------------------- |
| Only check messages, or check them in a repository without Node.js           | Quality 4                                    |
| Answer questions to write each message                                       | Commitprompt                                 |
| Set up commit messages for AI agents, Zed, or VS Code                        | Commitprompt                                 |
| Use Commitlint plugins, custom parsers, shared packages, or JavaScript files | Commitprompt                                 |
| Write with Commitprompt and check without Node.js                            | Both, with the rules in `.commitlintrc.json` |

Both tools read Commitlint rules from JSON and YAML files, so one file can serve
them. Commitprompt does not read the `commit` section of `quality.yml`.

When validation fails, Commitprompt identifies the violated rules, states that
the commit was blocked, and tells the author to correct the message in Zed or
VS Code. Do not use `--no-verify` to force it through.

## AI instruction assets

Project setup writes guarded `AGENTS.md` and GitHub Copilot sections from one
canonical source. It also installs reusable Commitprompt skills at
`.agents/skills/commitprompt/SKILL.md` and
`.claude/skills/commitprompt/SKILL.md`. Versioned copies ship in the package
under `templates/` for tools that need to inspect or copy the assets directly.

## Automation and AI tools

AI tools can use machine-readable commands without driving the terminal prompt.
Inspect the repository and staged diff first, then discover its allowed types:

```sh
commitprompt instructions --json
commitprompt scopes --json
commitprompt types --json
```

Pass structured answers to the formatter:

```sh
commitprompt format --json <<'JSON'
{
  "type": "feat",
  "scope": "cli",
  "subject": "accept structured input"
}
JSON
```

Only `type` and `subject` are required. Add `scope`, `body`, `breaking`, or
`issues` when they apply. Unknown fields are rejected so a misspelled name cannot
silently drop content.

Validate a complete message with the consuming repository's rules:

```sh
printf '%s\n' 'feat(cli): accept structured input' \
  | commitprompt validate --json
```

When a user has explicitly authorized the commit, an agent can format, validate,
check for staged changes, and commit in one operation:

```sh
commitprompt commit --yes --json < commit.json
```

The explicit `--yes` flag is required for non-interactive commits. Git hooks
continue to run. Git cleanup preferences do not strip comments, scissors
sections, or other content from the validated message. Use `--input <path>` to read a file instead of stdin and
`--cwd <path>` to load another repository's Commitlint configuration.

The package includes a complete [AI agent guide](AI.md) with its input, output,
exit-code, and safety contracts.

The exported formatter and validator remain available for custom integrations:

```js
import { createCommitlintValidator, formatCommitMessage } from '@santi020k/commitprompt'

const validator = createCommitlintValidator(process.cwd())
const message = formatCommitMessage({
  type: 'feat',
  scope: 'cli',
  subject: 'accept structured input'
})
const result = await validator.validate(message)

if (!result.valid) {
  throw new Error(result.errors.join('\n'))
}

process.stdout.write(message)
```

This keeps generation and enforcement separate: the AI proposes structured
content, while Commitprompt formats and validates the exact result with the
repository's rules.

## Programmatic API

```ts
import {
  createCommitlintValidator,
  createGitClient,
  formatCommitMessage,
  runAutomation,
  runCommitFlow,
  setupProject,
  setupWorkspaceEditors
} from '@santi020k/commitprompt'
```

The package is ESM-only. Every value and type exported from the package root is
part of the stable public API and follows semantic versioning. Files below
`dist/` and source-file paths are implementation details and are not supported
entry points.

- `formatCommitMessage(answers)` formats structured fields without touching Git.
- `createCommitlintValidator(cwd)` returns cached `validate(message)`,
  `getTypes()`, `getScopes()`, and `isScopeRequired()` operations.
- `createGitClient(cwd, options?)` checks the index and creates commits without
  using a package-manager-specific command.
- `runAutomation(options)` powers structured discovery, formatting, validation,
  and explicitly confirmed commit operations. Set `stripComments` when `validate`
  input comes from a Git commit message file.
- `runCommitFlow(options)` composes prompts, validation, confirmation, and Git
  operations for custom interactive integrations.
- The editor setup functions update Zed or VS Code settings while preserving
  unrelated configuration.
- `setupProject(options)` creates package metadata, enforcement, guarded agent
  instructions, and reusable skill files.
- `setupWorkspaceEditors(options)` creates tracked, repository-aware Zed and
  VS Code instructions and supports non-writing drift checks.

Commitprompt requires Node.js 22.18 or newer. Within a major version, additions
may extend returned objects, exported unions, or optional options; existing
documented behavior and required inputs will not change incompatibly.

## Upgrading from version 1

Most repositories only need to update the dependency. Check these changes if you
script the CLI or import the package:

- Options that a command does not use are now errors. For example, remove `--cwd`
  from `commitprompt format` and `--yes` from anything other than `commit`.
- Unknown fields in `format` and `commit` input are now errors. Optional fields
  can be omitted, and existing input that sends all six fields still works.
- `setup project` targets the workspace root when run from a workspace package.
  In version 1 it always configured the current directory.
- The package root no longer exports `collectCommitAnswers`, `confirmCommit`,
  `confirmRetry`, `resolveVSCodeSettingsPath`, `resolveZedSettingsPath`,
  `AGENT_SKILL_TEMPLATE`, `INSTRUCTION_START_MARKER`, `INSTRUCTION_END_MARKER`,
  `PROJECT_INSTRUCTION_BODY`, `PROJECT_INSTRUCTION_SECTION`, or
  `ZED_COMMIT_MESSAGE_INSTRUCTIONS`, nor the `ResolveVSCodeSettingsPathOptions`
  and `ResolveZedSettingsPathOptions` types. Use `runCommitFlow` for custom
  prompts, the files under `templates/` for instructions, and
  `COMMIT_MESSAGE_INSTRUCTIONS` instead of the Zed alias.

## License

MIT. Published artifacts bundle the Commitlint lint engine and include its
generated third-party notices in `dist/THIRD_PARTY_LICENSES.txt`.

## Resources

[Project overview](https://github.com/santi020k/commitprompt/blob/main/README.md) · [Contributing](https://github.com/santi020k/commitprompt/blob/main/CONTRIBUTING.md) · [License](https://github.com/santi020k/commitprompt/blob/main/LICENSE)
