# Diff base: merge-base, commits only

- **Status:** Accepted
- **Date:** 2026-11-21.
- Partly superseded by [0115 What a word, a number or nothing opens](0115-what-a-word-a-number-or-nothing-opens.md): where the comparison starts for a branch that is merged already, when the command is not given only `--base`

## Context and Problem Statement

**Why:** DiffThread reviews PRs that are ready for review, which are
commits. Diffing against the base tip would mix the reverse of every newer
base commit into a stale branch's walkthrough. Checking head out
separately keeps untracked files out of the analysed Project, so output
depends only on the two commits.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `--base <ref>` resolves to the merge-base of the base ref
and head — GitHub "Files changed" semantics — and that SHA is recorded as
`metadata.baseCommit` (with `headCommit`). M1 compares commits only:
`--head` defaults to `HEAD`, head is checked out into its own temporary
worktree, and uncommitted/untracked changes are never included (the CLI
warns on stderr when the checkout is dirty). Working-tree mode is a
deferred add-on (see `docs/ROADMAP.md`).
