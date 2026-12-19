---
"@santi020k/commitprompt": minor
---

Set up the Quality hook by default in repositories that Quality configures. When the project root has a `quality.yml` and the repository does not use Husky, `commitprompt setup project` adds its `commit-msg` validation step to `quality.yml` instead of installing Husky. A `husky` dependency or a `.husky` directory keeps the Husky hook, and `--only husky-hook` or `--only quality-hook` still chooses explicitly.
