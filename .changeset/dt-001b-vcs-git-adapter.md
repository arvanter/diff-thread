---
'@diffthread/vcs-git': minor
---

Implement the git adapter. Requires git 2.33 or later.

- `resolveRevisions` compares from the merge-base of `baseRef` and head (`HEAD` by default). Both commits are checked out into locked temporary worktrees without running hooks, LFS downloads or line-ending conversion. Worktrees left by killed runs are swept on startup. The `origin` remote, or else the first remote by name, is returned with credentials stripped, as `{ url, id }`.
- `getUnifiedDiff` gives the same files and hunks whatever the user's git config is, for a given git version. It pins colour, prefixes, external diff and textconv, attributes, the histogram algorithm, 3 context lines, rename detection, path quoting and full index hashes. The text after a hunk header's second `@@` can still vary and should be ignored.
- Refs that depend on the reflog or the clock are rejected, and several merge-bases resolve to the lowest SHA.
- Failures reject with an exported `GitError` carrying a code (`git-not-found`, `git-too-old`, `not-a-repo`, `unknown-ref`, `no-merge-base`, `git-failed`) and a readable message. Both calls honour an `AbortSignal`.
- Known limits: `.git/info/attributes`, custom filters and LFS are ignored; case-colliding or OS-invalid paths can't be checked out; output can differ between git versions.
