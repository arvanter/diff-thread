# Head ref default lives in the adapter

- **Status:** Accepted
- **Date:** 2026-11-21 (DT-001a review gate).

## Context and Problem Statement

**Why:** `HEAD` is a git token. Keeping it out of core means a non-git
adapter plugs in without core changing, which is the point of the
adapter inversion.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `analyze()` and the `VcsAdapter` contract take an optional
`headRef`. When it is omitted, the adapter uses its own name for "the
currently checked-out commit" (`HEAD` for git; e.g. `.` or `@` for other
VCSs) and reports the ref it used in `ResolvedRevisions.headRef`, which
becomes `metadata.headRef`. This refines "Diff base: merge-base, commits
only" above: `--head` still defaults to `HEAD` for git users. It also
supersedes the DT-001a plan's note that the default is core policy.
