# Read-only toward the reviewed repo

- **Status:** Accepted
- **Date:** 2026-11-30 (DT-001b review gate).
- Supersedes part of [0015 Diff ingestion details (DT-001)](0015-diff-ingestion-details-dt-001.md): no blanket prune
- Partly superseded by [0117 A pull request is read in a temporary repository](0117-a-pull-request-is-read-in-a-temporary-repository.md): which temporary writes a run for a pull request makes, and how its leftovers are known

## Context and Problem Statement

**Why:** a review tool must be safe to run on a checkout with work in
progress. Real worktrees were kept over a scratch-index checkout that
writes nothing to `.git`, because the admin entries are harmless and
cleaned up. A blanket prune was removed because it deleted users' own
worktree registrations.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** DiffThread never changes the user's work: their working
tree, index, refs, config, or other worktrees' registrations. It may make
temporary, non-destructive writes that it owns and always removes: the
two locked worktrees under the system temp directory and their admin
entries in `.git/worktrees/`. The stale sweep only removes entries
DiffThread created (its lock reason, its temp-folder prefix, a dead PID
on this host), never a blanket `git worktree prune`.
