# Diff ingestion details (DT-001)

- **Status:** Accepted
- **Date:** 2026-11-21.
- Partly superseded by [0019 Read-only toward the reviewed repo](0019-read-only-toward-the-reviewed-repo.md): no blanket prune

## Context and Problem Statement

**Why:** histogram gives cleaner code hunks; flags avoid a
trailing-newline change rendering as an apparent no-op; PID locks let
concurrent runs coexist while still cleaning up after killed ones (common
on Windows); `host/owner/repo` is clone-protocol-independent and won't
collide across hosts when multi-repo merging arrives.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:**

- Diff flags pinned regardless of user config: **histogram** algorithm,
  3 context lines, indent heuristic on, rename detection with an explicit
  threshold and limit, no colour/prefix overrides/external diff/textconv,
  unquoted non-ASCII paths.
- `\ No newline at end of file` markers leave `DiffHunk.lines` and become
  `oldNoNewlineAtEnd` / `newNoNewlineAtEnd` flags; `DiffHunk.header` is
  removed.
- Temporary worktrees are created locked with the owning PID; startup
  removes DiffThread worktrees whose process is gone, then prunes.
  SIGINT/SIGTERM run cleanup.
- `RepoRef.id`: `--repo-id`, else the `origin` remote (else first remote
  by name) as `host/owner/repo`, else the directory name. `remoteUrl` is
  stored with credentials stripped. `RepoRef.root` leaves the JSON.
- Run-dependent diagnostics (dirty-checkout warning, later `--timings`)
  go to stderr via the CLI, never into the Walkthrough.
- `SCHEMA_VERSION` → `0.2.0` (pre-1.0: breaking change bumps the minor).
