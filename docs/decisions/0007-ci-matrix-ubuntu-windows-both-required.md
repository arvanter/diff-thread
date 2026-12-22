# CI matrix: ubuntu + windows, both required

- **Status:** Accepted
- **Date:** 2026-11-16.
- Partly superseded by [0067 Page tools on Node 20](0067-page-tools-on-node-20.md): the browser test runs in its own `browser` job on ubuntu only

## Context and Problem Statement

**Why:** the pipeline shells out to git and handles filesystem paths —
cross-platform drift here is a correctness bug given the determinism
principle, not a nitpick to defer.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** lint/typecheck/test run on both `ubuntu-latest` and
`windows-latest` as separate parallel jobs; both must pass to merge.
