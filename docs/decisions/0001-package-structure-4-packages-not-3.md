# Package structure: 4 packages, not 3

- **Status:** Accepted
- **Date:** 2026-11-16.

## Context and Problem Statement

**Why:** makes the git/non-git seam a package boundary a future
`vcs-<other>` package can fill without `core` changing, not just an
internal convention.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `vcs-git`, `core`, `cli`, `web` — `vcs-git` split out of
`core` as its own package rather than a `core/src/vcs/` folder.
