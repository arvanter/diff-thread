---
'diffthread': minor
'@diffthread/core': minor
'@diffthread/vcs-git': minor
---

Open a branch or a pull request with one word: `diffthread view my-branch`, `diffthread view 192`, or `diffthread view` for the branch you are on. `--base` is no longer required: a change is compared with the main branch. Without `--project`, DiffThread now takes the nearest tsconfig that holds the changed code instead of `tsconfig.json` at the top, and asks when the change is in several projects.
