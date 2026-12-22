# Fixture format: real git repos, built at test time

- **Status:** Accepted
- **Date:** 2026-11-16.

## Context and Problem Statement

**Why:** exercises the real `resolveRevisions` git-worktree logic in
tests (not a mock), while avoiding nested `.git` directories inside this
repo (git treats those as submodules) and avoiding opaque binary `git
bundle` files that can't be reviewed in a normal diff.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `fixtures/<name>/base/` and `head/` are plain source
folders, no committed `.git`. `packages/core/test/helpers/build-fixture-repo.ts`
builds a throwaway git repo (`git init`, commit `base/`, commit `head/`)
immediately before a test runs.
