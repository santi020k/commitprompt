# Contributing

Thank you for improving Commitprompt.

## Setup

Use Node.js 22.23.4 or newer and the pnpm version declared in `package.json`
for repository development. The published CLI supports Node.js 22.18 or newer:

```sh
pnpm install
pnpm run validate
```

The CLI lives in `packages/commitprompt`; the website lives in `apps/docs`.
Keep Git operations, validation, message formatting, and terminal interaction
separated and covered by tests.

### Git hooks

The `quality` command is a native CLI installed separately from pnpm dependencies.
Install the version that `.quality-version` names, 4.1.0, with the
[Quality installation guide](https://quality.santi020k.com/getting-started/). On macOS or Linux:

```sh
curl --proto '=https' --tlsv1.2 -fsSL \
  https://raw.githubusercontent.com/santi020k/quality/v4.1.0/install.sh \
  | sh -s -- santi020k/quality v4.1.0
```

Quality refuses to run when it is not that version. Then install this repository's hooks:

```sh
quality --version
pnpm run hooks:install
quality hooks status
```

The managed hooks run staged-file checks, commit message validation, and the
full pre-push gate defined in `quality.yml`. The `commit-msg` hook runs
`quality commit check`, which reads the same `.commitlintrc.json` rules as
Commitprompt without starting Node.js, so it works before the CLI is built.
Write messages with `pnpm commit`, which runs this repository's Commitprompt.
Re-run `pnpm run hooks:install` after changing that configuration. Do not bypass
a failing hook.

## Affected pull request checks

Ordinary PRs limited to documentation source, public assets, browser tests, or `docs/` use
Turbo's `commitprompt-docs...` filter for build, typecheck, lint, coverage, and export checks.
Documentation browser tests, repository lint, spelling, and Knip still run.
CLI changes, shared configuration, manifests, unknown paths, missing history, pushes, manual runs,
and release branches keep the full task set, packed consumers, Node 24, and Windows validation.
The full `pnpm run validate` command and pre-push hook remain unchanged in scope.

Pull request title and change file checks run in CI before expensive validation and
remain part of the existing `Required checks` aggregate. Neither installs dependencies.
Title and label events rerun CI so changes cannot bypass those rules without changing
branch protection. `quality release status` fails when the package changed and no
change file describes it, so documentation-only pull requests need none. Prepared
`release/v<version>` branches and Quality's `release/next` branch validate consumed
change files, matching package versions and changelog entries instead of requiring
another change file. Ordinary pull requests retain the `skip-changelog` label
exception. Failed, cancelled or skipped metadata jobs block the aggregate.

The live dependency audit blocks ordinary and release pull requests, pushes to
`main`, and manual CI runs. The separate `Dependency audit` workflow runs daily
and on manual dispatch to surface new advisories between source changes.

Run `pnpm run test:ci` for the selector regression tests. To inspect a local plan, set
`CI_BASE_SHA` to the intended base and run `node scripts/ci-scope.mjs`; `--full` forces the full plan.
The comparison uses the merge base, includes deleted paths and both sides of renames, and combines
committed, staged, unstaged, and untracked paths unless `CI_HEAD_SHA` selects an explicit commit.
Git environment overrides cannot redirect that comparison. Uncertain history means full validation.

The rollout updates vulnerable Zod, Undici, and URI parser dependencies within their
existing major versions. Remove the scoped overrides when upstream ranges resolve patched versions.
Rollback is a corrective PR restoring full checks; never bypass release validation or replace
published version tags.

## Linting and formatting

[Pawl](https://pawl.santi020k.com) lints and formats the repository with Biome, using the
shared policy and the exceptions in `pawl.config.ts`. Quality runs it as a required task.

- `pnpm run lint:repo` checks the repository, and `pnpm run lint:fix` applies safe fixes.
- Run `pnpm exec pawl sync` after changing `pawl.config.ts`, and commit `biome.json`.
- `astro check` and Astro Doctor cover what Biome cannot see in Astro files.
- `pnpm run lint:spell` checks spelling with [Tilde](https://github.com/santi020k/tilde), using
  `tilde.toml`. Accept a project word with `pnpm exec tilde ignore <word>`.

## Documentation design

The documentation uses Lumen v6 and builds on the Commitprompt 2 mark: brand
yellow, ink, and cream. Follow [the documentation style guide](docs/design-guide.md)
for page structure, semantic tokens, motion, and browser verification.

Run `pnpm --filter commitprompt-docs run doctor` to scan the Astro files with Astro Doctor.
The documentation lint script also runs it and fails on warnings, and `quality check` runs it
as the `astro-doctor` task.

## Releases

[Quality](https://quality.santi020k.com/releases/) versions and publishes the package
from the change files in `.changeset`. Run `pnpm changeset` (`quality release add`) for
user-visible package changes. Choose patch, minor, or major according to semantic
versioning and describe the effect for users. `quality release status` shows the
version that the pending files produce.

After each merge to `main`, the Release workflow runs `quality release pr`, which
versions the change files on `release/next`, opens or updates its pull request, and
starts `ci.yml` on it. To prepare a release branch yourself, run
`quality release version` on `release/v<version>`. When a merged commit has no pending
change files, the workflow runs `quality release publish`: it runs `pnpm run validate`,
publishes the npm version with provenance, waits until npm serves it, then creates the
`v<version>` tag and its GitHub Release. A rerun continues an interrupted release.

## Pull requests

Use a Conventional Commit title, keep changes focused, and include tests for
behavior changes. CI checks the title with `quality commit check`, and
`pnpm run lint:commits` checks the commits of your branch.

## npm trusted publishing

The Release workflow publishes through [npm trusted publishing](https://docs.npmjs.com/trusted-publishers).
npm verifies the GitHub OIDC identity of the job, so the repository stores no npm token.
In the npm settings for `@santi020k/commitprompt`, the trusted publisher must use:

- Provider: GitHub Actions
- Organization or user: `santi020k`
- Repository: `commitprompt`
- Workflow filename: `release.yml`
- Environment name: `release`

Before publishing, the workflow performs the same token exchange as `npm publish` and stops
with a clear error if npm rejects it. To run only that check, select **Check npm trusted
publishing without publishing**, or use `gh workflow run release.yml --ref main -f check_npm_only=true`.
It does not create a release PR, publish, or tag.

## Published package verification

Release CI runs `pnpm run verify:published` after publication to verify the
package version, latest tag, download, and installed consumer workflows. It runs
after the version tag is created, because npm can take several minutes to serve
a new version. With the default settings, it retries for ten minutes.
`NPM_VERIFY_ATTEMPTS` accepts a positive integer and defaults to 16.
`NPM_VERIFY_DELAY_MS` accepts a finite nonnegative delay in milliseconds and
defaults to 5000; zero allows immediate retries. Each retry multiplies the
initial delay by its attempt number. The initial delay and every scheduled
retry must stay at or below 2147483647 milliseconds, Node's timer limit.
Fractional milliseconds follow Node's timer behavior: delays are truncated to
whole milliseconds, with a minimum timer delay of 1 millisecond. Invalid retry
settings fail before invoking npm.

## Documentation deployment

The CI workflow deploys documentation from `main` only after the required
validation jobs succeed, and only when `quality deploy plan` finds a change since
the last recorded deployment. The `deploy` section of `quality.yml` names the docs
package; Quality adds its workspace dependencies and the package sources that
Turbo's docs build reads. A commit that changes none of them skips the docs
artifact and the deployment job, and a failed deployment stays pending until a
later run delivers it. Dispatch CI on `main` with `force-docs-deploy` to deploy anyway,
for example after rotating a secret. A manual dispatch from another branch
validates without deploying. Production credentials are fetched through the
existing Infisical OIDC identity in the protected `docs-production` environment.

`quality deploy run` writes `release.json` with the commit, deploys to Cloudflare
Pages, checks that the home page, documentation page, and sitemap answer and that
`release.json` names the deployed commit, then records a `production-docs` GitHub
deployment. The live metadata inspection then checks every page in the sitemap.
Failed checks fail the deployment job and required checks; inspect the deployment
and restore service through a corrective pull request and CI run.

### Rollout benchmark

A local macOS/Node 22.23.1 run compared the Node 22 CI commands for the same docs
page edit, including audit, selector tests, browser tests, Turbo checks, repository
checks, and the packed consumer when required. With separate empty task caches,
full validation took 25.55 s and affected validation took 23.46 s (8.2% less).
Two alternating warm-cache runs had medians of 9.41 s and 2.03 s
(78.5% less), largely by avoiding the unchanged CLI consumer check.
Installation, browser downloads, and the Node 24/Windows jobs are excluded; compiler
caches were prewarmed equally and remote caching was disabled. These measurements
establish local task savings, not a prediction of total hosted CI duration.

### Quality and deployment reuse

Use Quality 4.1.0 (`.quality-version`). Workflows install that release with
`.github/actions/setup-quality`, and the shared Quality actions are pinned to its
immutable release revision. The validation job runs `quality stack check`, which
fails when Pawl, Tilde, OG, Lumen UI, or Astro Doctor is outdated, incompatible, or
deprecated for that release, or when its setup is missing. The independent CI impact job records a committed-source
shadow plan and exercises the real CLI against representative changes. It does not
replace existing affected checks or full release qualification. Unknown paths,
shared configuration and missing history select every policy node; security remains
fresh. Run `QUALITY_BINARY=/path/to/quality pnpm run test:ci` to exercise the policy.

Documentation now builds once in validation. An immutable same-run artifact carries
its Git revision, workflow run ID and content digest. Deployment downloads its exact
artifact ID and compares the digest against the successful build job before fetching
production credentials. Rerun failed deployment jobs to reuse the verified build;
rerunning all jobs creates a new attempt-specific artifact. Expired artifacts require
a complete rerun. Production runs serialize while superseded PR checks cancel.
Deployment no longer waits for the Windows package smoke, which the aggregate still requires.
The aggregate rejects missing selectors and skipped selected jobs. Roll back through
a corrective PR restoring build-and-deploy, retaining all required checks.

### Shared cache inputs and security qualification

Turbo hashes the shared compiler and spelling configuration explicitly. Pawl always runs.
The resolved CI runtime identity also invalidates task hashes across Node/pnpm changes.
The docs build hashes `PUBLIC_SITE_URL`, including downstream browser consumers.
Actual Turbo regression fixtures verify configuration/environment invalidation
and preserve cache hits for unrelated root README changes.

Scoped `pnpm-workspace.yaml` overrides keep transitive dependencies on patched versions.
Remove each one when the upstream range resolves a fixed version. Root and docs development
needs Node 22.23.4; the published CLI engine contract is unchanged.

The live dependency audit reported zero vulnerabilities on 2026-11-23. This is a
time-specific registry result, not evidence that the previously reported picomatch
advisory received a fix. Release audits remain fresh and blocking; no suppression
or exception is added.
