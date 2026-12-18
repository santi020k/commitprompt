---
"@santi020k/commitprompt": minor
---

Suggest a scope from the staged files. When every staged path that names a scope names the same one, the interactive prompt offers it as the default scope answer: press Enter to accept it, type another scope, or enter `-` to clear it. Configured `scope-enum` values are matched against path segments; without them, the workspace package directory is suggested. Lockfiles, changesets, and other paths that name no scope do not prevent a suggestion.
