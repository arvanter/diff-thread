---
'@diffthread/core': minor
'@diffthread/vcs-git': minor
'diffthread': minor
---

Invert the VCS dependency and move the Walkthrough schema to 0.2.0.

- `@diffthread/core` defines the `VcsAdapter` contract, and `analyze()` takes one (`vcs`) plus optional `headRef`, `repoId`, `signal` and `onDiagnostic`. Core no longer depends on `@diffthread/vcs-git`. Once the signal fires, any failure is reported as `AnalysisAbortedError`, and a failed cleanup becomes a diagnostic instead of hiding the result.
- Schema 0.2.0 (breaking):
  - new `FileDiff`
  - `DiffHunk.header` removed in favour of `oldNoNewlineAtEnd`/`newNoNewlineAtEnd`
  - `RepoRef.root` removed
  - `metadata.baseCommit`/`headCommit` added
  - `metadata.startedAt`/`timings` removed, so the Walkthrough has no run-dependent data
- `@diffthread/vcs-git`'s exported types match the new contract: merge-base, commits only, `basePath`, an optional `headRef` defaulting to `HEAD`, optional `AbortSignal`s, and `getUnifiedDiff(revisions, signal?)`.
- CLI: adds `--repo-id`, sends diagnostics to stderr, prints error causes, and cleans up on SIGINT/SIGTERM (exit 130/143; a second signal exits immediately).
