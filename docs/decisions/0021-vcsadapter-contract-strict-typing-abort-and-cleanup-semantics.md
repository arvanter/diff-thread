# VcsAdapter contract: strict typing, abort and cleanup semantics

- **Status:** Accepted
- **Date:** 2026-11-21 (DT-001a review gate).
- Partly superseded by [0118 VcsAdapter types have to fit, not be identical](0118-vcsadapter-types-have-to-fit-not-be-identical.md): how closely the types of `@diffthread/vcs-git` have to match core's

## Context and Problem Statement

**Why:** the DT-001a review gate found that method bivariance let the
packages drift unnoticed, and that Ctrl-C (which also kills the git child
process) or a failed Windows worktree removal could mask the real outcome
or produce the wrong exit code.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:**

- `VcsAdapter` members are function-typed properties, not methods, so
  parameters are checked strictly rather than bivariantly. The CLI asserts
  at compile time that vcs-git's exported types are _identical_ to core's,
  not merely assignable.
- Both adapter calls take an optional `AbortSignal`. On abort the adapter
  stops its subprocesses, cleans up and rejects. `analyze()` reports any
  failure that happens after the signal fired as `AnalysisAbortedError`,
  with the original error as `cause`.
- If `resolveRevisions` rejects, the adapter has already removed what it
  created. `cleanup()` is idempotent, safe to call concurrently, and may
  reject. `analyze()` reports a cleanup failure via `onDiagnostic` and
  never lets it replace the analysis outcome.
- The adapter types are runtime-only, so they are exempt from the
  `SCHEMA_VERSION` rule, which covers only types reachable from
  `Walkthrough`.
