# VCS adapter: dependency inversion, CLI as composition root

- **Status:** Accepted
- **Date:** 2026-11-19 (design review item 2; recorded 2026-11-21).

## Context and Problem Statement

**Why:** makes the VCS boundary a compile-time fact rather than a
convention — no `core/src` file can reach git, and a future
`vcs-<other>` package plugs in without `core` changing at all.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `core` defines a `VcsAdapter` type (`resolveRevisions` +
`getUnifiedDiff`) and `analyze()` takes one as input. `@diffthread/core`
has no runtime dependency on `@diffthread/vcs-git`; `vcs-git` satisfies
the type structurally without importing `core`. `cli` constructs the git
adapter and passes it in.
