# @santi020k/commitprompt

## 2.1.0

### Minor Changes

- Set up the Quality hook by default in repositories that Quality configures. When the project root has a `quality.yml` and the repository does not use Husky, `commitprompt setup project` adds its `commit-msg` validation step to `quality.yml` instead of installing Husky. A `husky` dependency or a hook file in `.husky` keeps the Husky hook, and `--only husky-hook` or `--only quality-hook` still chooses explicitly. ([b99ca3e](https://github.com/santi020k/commitprompt/commit/b99ca3e2f38eaa032cc751f1798faf7eafcea912))

- Suggest a scope from the staged files. When every staged path that names a scope names the same one, the interactive prompt offers it as the default scope answer: press Enter to accept it, type another scope, or enter `-` to clear it. Configured `scope-enum` values are matched against path segments; without them, the workspace package directory is suggested. Lockfiles, changesets, and other paths that name no scope do not prevent a suggestion. ([8c09a4d](https://github.com/santi020k/commitprompt/commit/8c09a4d37cb192825c49fa5eb51b50cce8ac213b))

## 2.0.0

### Major Changes

Simplify the CLI, automation input, and programmatic API.

#### Breaking changes

- Reject options that a command does not use, such as `types --yes` or `format --cwd`.
- Reject unknown fields in `format` and `commit` input so a misspelled name cannot silently drop content.
- Configure the workspace root when `setup project` runs inside a workspace package, and the nearest package when it runs in a subdirectory. Results include the selected `root`.
- Remove prompt helpers, settings-path helpers, instruction templates, markers, and the Zed instruction alias from the package root. The [upgrade guide](./README.md#upgrading-from-version-1) lists the removed exports and their replacements.

#### Improvements

- Keep earlier answers when revising an invalid message. Press Enter to keep an answer or enter `-` to clear an optional one.
- Make `scope`, `body`, `breaking`, and `issues` optional in structured input and `formatCommitMessage()`.
- Add `--help` to every command and accept inline option values such as `--cwd=path`.
- Introduce the Commitprompt 2 identity. A commit ring now resolves into a prompt chevron, with custom lettering to match. The package guide, documentation site, icons, and social cards all use the new artwork.

### Patch Changes

- Ignore Git comments and the `git commit --verbose` diff when `validate --input` reads a commit message file. Long staged paths and diff lines no longer block valid commits. Custom `core.commentChar` and `core.commentString` values are respected, and standard input is still validated exactly as sent. Comment lines stay in the checked message when Git keeps them, such as with `commit.cleanup=whitespace`, and a message with only comments is rejected. Run `commitprompt setup project --only quality-hook` again to update an npm Quality hook.

- Offer to retry, edit, or quit when Git or a hook rejects an interactive commit, instead of discarding the answers.

- Require a scope in the prompt and in AI instructions when the repository enables `scope-empty` as an error. `createCommitlintValidator()` now returns `isScopeRequired()`, and `runCommitFlow()` accepts `scopeRequired`.

- Use `husky install` in the `prepare` script unless the repository requires Husky 9 or later. In earlier versions, `husky` alone does not install hooks.

- Replace an existing Commitlint command in the Husky hook where it stands. Hooks such as `commitlint --edit "$1" && exit 0` no longer accept every message after `setup project`, and `npx --no -- commitlint --edit $1` no longer rejects every message. If an earlier setup changed your hook, replace any `true` command it left there with `commitprompt validate --input "$1"`.

- Stop `setup project` when another setup run is writing the same project or when a file it depends on changed, instead of losing a change.

- Show the type descriptions from a repository's Commitlint `prompt` settings.

- Reject a blank `type` or `subject` in structured input, and report a `--cwd` directory that does not exist instead of using the default rules.

- Accept breaking-change headers such as `feat!: drop Node.js 20` in repositories without a Commitlint configuration. The default rules now use the matching Conventional Commits parser.

- Update the bundled Commitlint packages to 21.3, so validation recognizes the `header-breaking-change` rule that `@commitlint/config-conventional` 21.3 enables. Pin the installed preset to the same exact version as the bundled engine, so a newer preset can no longer enable rules that the engine lacks.

## 1.2.0

### Minor Changes

- Configure commit-message validation as an idempotent `quality.yml` hook step
  as an explicit opt-in action. Preserve the released Husky action and default
  setup behavior. Preserve unrelated quality hook steps and select
  the repository's npm, pnpm, or Yarn invocation automatically.

### Patch Changes

- Recognize configured commit type names regardless of input case while preserving the configured spelling in the generated message.

- Report the pnpm workspace file for dependency setup actions that only repair a missing catalog entry, including check and dry-run results.

- Improve the package README with project identity, section navigation, and resource links while preserving its command and API examples. Add full-width light and dark banners and a centered badge row to the root, app, and package guides.

- Decode stdin incrementally with a streaming UTF-8 decoder so Unicode characters split across Buffer chunks no longer corrupt `format`, `validate`, and `commit` input.

- Forward validation flags and commit-message paths correctly through Yarn Classic when generating Quality hooks. Preserve unrelated configuration and keep repeated setup idempotent.

- Detect orphaned, reversed, or duplicated Commitprompt markers in Zed's `commit_message_instructions` before reusing the managed section, preventing a corrupted guarded block from being silently merged or overwritten.

- Repair missing dependencies in flow-style pnpm catalogs while preserving workspace comments and named catalogs. Validate workspace YAML before writing and reject repairs that would change shared catalog aliases.

- Decode file URL export targets when loading consumer configurations, including
  encoded Unicode, spaces, and wildcard matches. Resolve conditional exports in
  declaration order and respect blocked targets instead of loading a later sibling.
  
  Configurations with only a `module` export condition must use `import` or
  `default`, matching Node's standard import conditions. Legacy top-level `module`
  metadata remains supported when no exports map is present.

- Allow numeric-looking configured types and scopes to be selected by name when the input does not match a menu number. Existing numbered selections keep their precedence.

- Validate every selected workspace editor before writing any of their settings, so a malformed Zed configuration no longer leaves VS Code settings partially modified.

- Commit with `--cleanup=verbatim` so a validated commit message is stored exactly as generated, even when the consumer's Git configuration sets `commit.cleanup` to `strip` or `scissors`.

- Preserve manifest indentation, CRLF line endings, and trailing newline choices
  when setup changes package.json. Leave semantically correct Quality hooks
  untouched, including authored flow sequences, block names, comments, and metadata.
  Update stale Commitprompt steps in place while preserving unrelated fields and
  comments, and reject malformed hook structures before writing project files.

- Refresh configuration loading and Conventional Commits dependencies with their latest compatible stable releases and updated security fixes. Preserve the Node.js 22.18 minimum and native TypeScript configuration support.

- Preserve unchanged package manifests during project setup and reject malformed manifest fields or instruction markers before writing configuration files.

- Reject missing validation input before loading repository configuration, preventing unhandled configuration errors and preserving machine-readable CLI diagnostics.

- Stop silently loading a package's root entry point when an extended configuration, parser preset, or plugin specifier requests a missing subpath, including packages without an `exports` map. Preserve valid legacy subpath imports and resolve consumer-local import-only array exports without falling back to unrelated legacy entry points. Skip invalid array targets consistently with Node, including traversal and reserved node_modules paths.

- Reject malformed VS Code commit-instruction entries and malformed Zed `agent`/`commit_message_instructions` fields with a clear error instead of crashing on null entries or silently overwriting existing settings.

- Resolve `extends` and parser preset specifiers through import-only packages that
  declare wildcard subpath exports (for example `"./presets/*": { "import":
  "./configs/*.mjs" }`), matching Node's own precedence: exact keys first, then the
  most specific overlapping pattern, with substituted matches rejected if they
  would traverse outside the package. Preserve dollar characters literally during
  substitution, reject empty matches and encoded path separators, and honor exact
  null exclusions and conditional array targets.

## 1.1.0

### Minor Changes

- [`fb31a69`](https://github.com/santi020k/commitprompt/commit/fb31a696c99dc840514731e894e31ff46076af2a) Thanks [@santi020k](https://github.com/santi020k)! - Accept comments and trailing commas when adding commit-generation instructions to VS Code settings.

  Add `commitprompt setup project` to configure the development dependency, package script, Husky commit-message validation, and guarded AI instructions. Include check, dry-run, and JSON output modes for automation. Setup detects and reports the repository package manager without invoking it, leaving dependency installation and lockfile updates under explicit user control.

  Add repository-aware workspace editor setup, published AI instruction templates, reusable agent skills, and clearer blocked-commit diagnostics.

  Load JavaScript, JSON, YAML, and native Node.js TypeScript Commitlint configuration without the transitive TypeScript loader, removing its mandatory TypeScript peer warnings from minimal Yarn consumers.

  Bundle the Commitlint lint engine with generated third-party license notices, reducing the installed dependency surface and removing Yarn Classic's transitive `es-toolkit` manifest warning.

## 1.0.0

### Major Changes

- [#13](https://github.com/santi020k/commitprompt/pull/13) [`17fe261`](https://github.com/santi020k/commitprompt/commit/17fe2619fa99cddf30550e15403e43ae6b7dbfc9) Thanks [@santi020k](https://github.com/santi020k)! - Release Commitprompt 1.0 with a stable ESM CLI and programmatic API for
  interactive Conventional Commits, repository-aware validation, editor setup,
  and explicitly authorized automation workflows.

### Minor Changes

- [#13](https://github.com/santi020k/commitprompt/pull/13) [`4e693f0`](https://github.com/santi020k/commitprompt/commit/4e693f0b44ce412fab9770556339e8dc60db12c2) Thanks [@santi020k](https://github.com/santi020k)! - Use repository `scope-enum` values in interactive prompts and AI instructions,
  and expose configured scopes through `getScopes()` and `commitprompt scopes`.

### Patch Changes

- [#13](https://github.com/santi020k/commitprompt/pull/13) [`f229070`](https://github.com/santi020k/commitprompt/commit/f229070bccf5fdba33f090af06e7edf389fa4b70) Thanks [@santi020k](https://github.com/santi020k)! - Harden editor setup with shared atomic settings updates, clarify when built-in
  Commitlint rules are used, and expand executable and cross-platform package
  coverage.

- [#13](https://github.com/santi020k/commitprompt/pull/13) [`d4fe101`](https://github.com/santi020k/commitprompt/commit/d4fe1013f1004959d5feb201bb98db64a9c16764) Thanks [@santi020k](https://github.com/santi020k)! - Preserve the Node shebang in the compiled CLI so package consumers can execute
  the published binary directly.

- [#13](https://github.com/santi020k/commitprompt/pull/13) [`40d5483`](https://github.com/santi020k/commitprompt/commit/40d548322190181ee96d9d76b29682033fb3d780) Thanks [@santi020k](https://github.com/santi020k)! - Keep the familiar curated prompt order when a repository uses the standard
  Conventional Commits type set, while preserving repository-defined type sets,
  and document migration from Commitizen, Czg, or a local prompt.

- [#13](https://github.com/santi020k/commitprompt/pull/13) [`0dc1e8a`](https://github.com/santi020k/commitprompt/commit/0dc1e8aeb4efd1eff481bf08d7f32046a6d1d1fd) Thanks [@santi020k](https://github.com/santi020k)! - Publish source maps with the compiled package and protect the stable v1 root API
  with an explicit compatibility contract.

- [#13](https://github.com/santi020k/commitprompt/pull/13) [`fbeec53`](https://github.com/santi020k/commitprompt/commit/fbeec53ccb17fdbe56e17fa807f4f627d0a967c4) Thanks [@santi020k](https://github.com/santi020k)! - Use repository-defined commit types in automation instructions and reject unconfirmed automated commits before reading input.

## 0.2.1

### Patch Changes

- [#9](https://github.com/santi020k/commitprompt/pull/9) [`7840f0a`](https://github.com/santi020k/commitprompt/commit/7840f0a536101c2fad9129d2aa8c5e6c9c4aba64) Thanks [@santi020k](https://github.com/santi020k)! - Support trailing commas when configuring Zed JSONC settings.

## 0.2.0

### Minor Changes

- Add machine-readable `instructions`, `types`, `format`, `validate`, and
  explicitly confirmed `commit` commands for AI agents, ship an AI integration
  guide, and publish LLM-readable documentation discovery files.

## 0.1.1

### Patch Changes

- [`a1486d2`](https://github.com/santi020k/commitprompt/commit/a1486d25748bba2043e60c6485b2c35e1c3e6833) Thanks [@santi020k](https://github.com/santi020k)! - Publish Commitprompt under the `@santi020k` npm scope and update installation and programmatic API examples for the scoped package name.

## 0.1.0

### Minor Changes

- [`c9a9f36`](https://github.com/santi020k/commitprompt/commit/c9a9f36151277ad7d2f619bff8a9d8018ab550ef) Thanks [@santi020k](https://github.com/santi020k)! - Release the first public version of Commitprompt with repository-aware
  Commitlint validation, staged-change checks, message previews, and a neutral
  cross-package-manager binary.

- [`cdfd985`](https://github.com/santi020k/commitprompt/commit/cdfd9857d66496a2ab8ff0dbba0b4073f119159e) Thanks [@santi020k](https://github.com/santi020k)! - Use built-in Conventional Commits validation when a repository has no
  Commitlint configuration, derive prompt types from repository rules, allow
  invalid messages to be revised, and support multiline commit bodies.

- [`91f3536`](https://github.com/santi020k/commitprompt/commit/91f353606aafde2b295d2ad1f4a23391e215c56b) Thanks [@santi020k](https://github.com/santi020k)! - Add `commitprompt setup zed` and `commitprompt setup vscode` to configure the
  editors' native commit-message generators for Conventional Commits across every
  project.

### Patch Changes

- [`bce0fa8`](https://github.com/santi020k/commitprompt/commit/bce0fa88c62299f1b0f2e5926dbbaab6b9a461b8) Thanks [@santi020k](https://github.com/santi020k)! - Resolve Zed and VS Code settings paths with the target platform's path syntax so editor setup works consistently across operating systems.
