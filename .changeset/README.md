# Change files

Each Markdown file in this directory describes one change that package consumers can observe.
Quality reads them to choose the next version, write the changelog and prepare the release pull
request.

```bash
pnpm changeset                  # runs quality release add
quality release status          # shows the version the pending files produce
```

Name `@santi020k/commitprompt` only. The documentation site is not released. See
[Releases](../CONTRIBUTING.md#releases) for the release flow.
