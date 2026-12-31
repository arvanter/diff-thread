# @diffthread/vcs-git

## 0.3.0

### Minor Changes

- 5847569: The new `findRevisions()` finds what to compare for a branch, for a pull request by its number or address, or for the branch that is checked out, and gives an adapter that checks it out. A pull request is downloaded into a temporary folder, and the reviewed repository is not written to. `GitErrorCode` is now a constant with all codes, as well as a type.

## 0.2.0

### Minor Changes

- 3a3fd5c: Invert the VCS dependency and move the Walkthrough schema to 0.2.0.

  - `@diffthread/core` defines the `VcsAdapter` contract, and `analyze()` takes one (`vcs`) plus optional `headRef`, `repoId`, `signal` and `onDiagnostic`. Core no longer depends on `@diffthread/vcs-git`. Once the signal fires, any failure is reported as `AnalysisAbortedError`, and a failed cleanup becomes a diagnostic instead of hiding the result.
  - Schema 0.2.0 (breaking):
    - new `FileDiff`
    - `DiffHunk.header` removed in favour of `oldNoNewlineAtEnd`/`newNoNewlineAtEnd`
    - `RepoRef.root` removed
    - `metadata.baseCommit`/`headCommit` added
    - `metadata.startedAt`/`timings` removed, so the Walkthrough has no run-dependent data
  - `@diffthread/vcs-git`'s exported types match the new contract: merge-base, commits only, `basePath`, an optional `headRef` defaulting to `HEAD`, optional `AbortSignal`s, and `getUnifiedDiff(revisions, signal?)`.
  - CLI: adds `--repo-id`, sends diagnostics to stderr, prints error causes, and cleans up on SIGINT/SIGTERM (exit 130/143; a second signal exits immediately).

- a0bebb1: Implement the git adapter. Requires git 2.33 or later.

  - `resolveRevisions` compares from the merge-base of `baseRef` and head (`HEAD` by default). Both commits are checked out into locked temporary worktrees without running hooks, LFS downloads or line-ending conversion. Worktrees left by killed runs are swept on startup. The `origin` remote, or else the first remote by name, is returned with credentials stripped, as `{ url, id }`.
  - `getUnifiedDiff` gives the same files and hunks whatever the user's git config is, for a given git version. It pins colour, prefixes, external diff and textconv, attributes, the histogram algorithm, 3 context lines, rename detection, path quoting and full index hashes. The text after a hunk header's second `@@` can still vary and should be ignored.
  - Refs that depend on the reflog or the clock are rejected, and several merge-bases resolve to the lowest SHA.
  - Failures reject with an exported `GitError` carrying a code (`git-not-found`, `git-too-old`, `not-a-repo`, `unknown-ref`, `no-merge-base`, `git-failed`) and a readable message. Both calls honour an `AbortSignal`.
  - Known limits: `.git/info/attributes`, custom filters and LFS are ignored; case-colliding or OS-invalid paths can't be checked out; output can differ between git versions.

- a976099: Ready for the first release on npm.

  - `diffthread --version` prints the version of the installed package.
  - Each package has a README, and `@diffthread/core` and `@diffthread/vcs-git` hold only the compiled code and LICENSE, without their source, tests and build info.
  - `@diffthread/vcs-git` names the Node versions it runs on.

### Patch Changes

- Stopping a run just as git makes a worktree no longer leaves a folder in `.git/worktrees`.
- b81a6a7: Implement `parseDiff`, which turns the adapter's git-style extended unified diff into a complete, deterministically ordered `FileDiff[]`.

  - Reads the extended headers itself (new/deleted file mode, rename from/to, binary, mode changes, C-quoted paths). jsdiff parses only the hunk bodies.
  - Pure renames, binaries, empty files and mode-only changes are kept, with zero hunks.
  - `\ No newline at end of file` markers become `oldNoNewlineAtEnd`/`newNoNewlineAtEnd`. Start lines keep unified-diff semantics, so an empty side starts at 0.
  - Files are sorted by path by code point, independent of input order. Hunks are sorted by position.
  - Input outside the adapter contract (copy headers, unknown headers, hunk counts that don't match) throws an exported `DiffParseError` carrying the file path and input line. Nothing is dropped silently.

  `@diffthread/vcs-git`: `getUnifiedDiff` rejects a diff in which a changed file's path is not valid UTF-8 with a `GitError`, instead of replacing the bytes with U+FFFD, which could merge two different paths into one. File contents are not checked.
