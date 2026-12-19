# Pull request commands (sketch)

Status: proposal, not implemented.

Commitprompt gives agents a safe way to write commits: load the repository
rules, pass structured fields, validate the exact message, and act only when the
user authorizes it. This sketch applies the same workflow to pull request
descriptions.

## Goals

- Write the description from the branch, not from the agent's memory of the
  session.
- Keep every heading and checkbox of the repository's pull request template.
- Tick only what is true. A validation box needs a command that ran and passed.
- Stay offline and host-neutral: Git and repository files only, no token, no
  network.
- Keep Git access, template parsing, formatting, and validation in separate
  modules, like the commit workflow.

## Out of scope

- Opening the pull request. The agent runs `gh pr create --body-file`, or the
  host's equivalent, after the user authorizes it. See open question 3.
- Running checks. Quality owns them: the agent runs `quality impact plan` and
  `quality release status` and reports the result in the body.
- Writing prose. Commitprompt supplies facts and structure; the agent writes the
  summary.

## Commands

### `commitprompt pr context --json [--base <ref>]`

Collects what an agent needs to describe the branch.

The base is `--base`, then `origin/HEAD`, then the first of `origin/main`,
`origin/master`, `main`, and `master` that exists. The range runs from the merge
base to `HEAD`, the comparison `git diff <base>...HEAD` makes.

```json
{
  "base": "origin/main",
  "mergeBase": "2cbf7f9708d36e380ba16243b960df066942a155",
  "commits": [
    {
      "hash": "4e1f0a2",
      "header": "feat(setup): choose the Quality hook in Quality repositories",
      "type": "feat",
      "scope": "setup",
      "subject": "choose the Quality hook in Quality repositories",
      "breaking": false,
      "issues": []
    }
  ],
  "files": [
    { "path": "packages/commitprompt/src/project.ts", "status": "modified", "scope": "commitprompt" },
    { "path": ".changeset/set-up-the-quality-hook-by.md", "status": "added", "scope": null }
  ],
  "scopes": ["commitprompt"],
  "breaking": false,
  "changeFiles": [".changeset/set-up-the-quality-hook-by.md"],
  "suggestedTitle": "feat(setup): choose the Quality hook in Quality repositories",
  "template": {
    "path": ".github/PULL_REQUEST_TEMPLATE.md",
    "sections": [
      { "heading": "Summary", "prompt": "What changed, and why?", "items": [] },
      {
        "heading": "Type",
        "prompt": null,
        "items": ["Feature", "Fix", "Documentation", "Maintenance"]
      }
    ]
  }
}
```

- Commits are parsed with the parser the validator uses. A commit that does not
  parse, such as a merge, keeps its header with `type: null`.
- File scopes reuse the staged-scope suggestion: a configured `scope-enum` value
  named by a path segment, otherwise the workspace package directory.
- `suggestedTitle` is the header of the only commit, and `null` when there are
  several. Repositories that squash-merge turn the title into the commit header,
  so it must pass the commit rules.
- The template is the first match, ignoring case, of
  `.github/pull_request_template.md`, `docs/pull_request_template.md`,
  `pull_request_template.md`, and `.gitlab/merge_request_templates/Default.md`.
  A `.github/PULL_REQUEST_TEMPLATE/` folder lists its templates, and
  `--template <name>` picks one. Without a template, a built-in one has Summary,
  Changes, Validation, Breaking changes, and Related issues.
- `changeFiles` lists `.changeset/*.md` files the range adds or changes, except
  `README.md`. Commitprompt reports them; `quality release status` decides
  whether one is required.

### `commitprompt pr format --json`

Reads structured fields from stdin or `--input <path>` and prints the title and
body, as `format` does for commits.

```json
{
  "title": "feat(setup): choose the Quality hook in Quality repositories",
  "sections": {
    "Summary": "Setup now adds its commit-msg step to quality.yml when the repository uses Quality and not Husky.",
    "Affected surfaces": { "checked": ["Commitprompt CLI or public API", "Documentation website"] },
    "Type": { "checked": ["Feature"] },
    "Validation": {
      "checked": [
        "`pnpm run typecheck`",
        "`pnpm run lint`",
        "Not run, reason: the packed install check was not run locally"
      ]
    },
    "Release notes": { "checked": ["Change file added (`pnpm changeset`) for user-visible package changes"] }
  }
}
```

- A string fills the section and replaces its `<!-- prompt -->` comment.
- `checked` ticks items by their exact label. A label that ends with `reason:`
  matches by prefix, and the rest of the entry becomes the answer.
- `text` can go next to `checked` for a note under the list.
- An unknown section or label is an error, like an unknown commit field.
- The output is `{ "title": "...", "body": "..." }`. The body keeps the
  template's headings, their order, and the boxes left unchecked.

### `commitprompt pr validate --json [--input <path>] [--title <text>]`

Checks the exact body before anyone sends it. It exits with status 0 when the
body is valid and 1 when it is not, and prints `{ valid, errors, warnings }` like
`validate`.

Errors:

- A template heading is missing, renamed, or out of order.
- A section is empty or still holds only its template prompt.
- A checkbox section has nothing ticked and no note.
- A ticked `reason:` item has no reason.
- The title breaks the repository's commit rules, when `--title` is given.

Warnings:

- The branch has a breaking commit and the body does not mention it.
- A commit references an issue that the body does not.

It reads the template and the branch's commits. It never runs checks or uses the
network.

## Agent workflow

1. Run `commitprompt pr context --json`.
2. Read the diff of the range and write the summary for users, not as a list of
   commits.
3. Run `quality impact plan --base <base>`, then the selected checks, or note why
   one did not run.
4. Run `quality release status`.
5. Pass the fields to `commitprompt pr format --json`.
6. Run `commitprompt pr validate --json --title <title>` on the exact body.
7. Show the title and body to the user. Open the pull request only when they
   authorize it, with `gh pr create --title <title> --body-file <path>`.

## Setup and AI assets

- A `commitprompt-pr` skill in `templates/skills`, installed by the existing
  `agent-skill` and `claude-skill` actions, so setup needs no new action.
- A pull request part inside the guarded `AGENTS.md` and Copilot sections.
- `setup editors` could write the VS Code Copilot pull request instructions next
  to the commit ones. Check that VS Code still offers that setting first.

## Code layout

- `src/pull-request/git.ts`: base, merge base, commits, and changed paths.
- `src/pull-request/template.ts`: finds the template and parses its sections,
  prompts, and checkbox items.
- `src/pull-request/format.ts`: fills the template from the fields.
- `src/pull-request/validate.ts`: checks the body and title.
- `src/commands/pull-request.ts`: options and CLI wiring.
- `scope-suggestion.ts` already accepts any list of paths, so only the Git
  listing is new.
- `runAutomation` gains `pr-context`, `pr-format`, and `pr-validate`, a minor
  public API change.

Parsing and validation are pure functions, so they can move to the native 3.0
build together with the commit rules.

Tests cover template fixtures (GitHub, GitLab, a template folder, none, CRLF),
format then validate on every fixture, each validation error, the Git range in a
temporary repository, and all three commands in the packed npm, pnpm, and Yarn
consumers.

## Open questions

1. Name the command `pr`, `pull-request`, or both? GitLab calls it a merge
   request.
2. One skill or two? A separate skill triggers on its own description; one keeps
   a single file to maintain.
3. Add `pr create --yes` that calls `gh`? It would match `commit --yes`, but
   brings in a host-specific tool and its credentials. This sketch leaves it out.
4. Run `pr validate` in CI on the real body? A GitHub Action could write the body
   from the event payload to a file and pass it with `--input`.
5. Ship it after 2.1, so 2.1 stays limited to what this branch already holds?
