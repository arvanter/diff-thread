# Fixture commits have fixed hashes

- **Status:** Accepted
- **Date:** 2026-12-14 (DT-007b).

## Context and Problem Statement

**Why:** the end-to-end snapshots compare the whole Walkthrough with
nothing stripped (EP-001), which needs the hashes in it to be stable.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `buildFixtureRepo` sets `GIT_AUTHOR_DATE` and
`GIT_COMMITTER_DATE` to one fixed value (git's raw `<epoch> +0000` form,
no date parsing) beside the fixed identity, so a fixture's commits, and
the refs and commits the Walkthrough records in `metadata`, are the same
on every run and OS. Fixture files are all mode `100644` with no symlinks
and `.gitattributes` keeps them LF, so the trees match across OSes too. A
test pins the `simple-call-chain` hashes, so a cross-OS difference fails
there with a clear message rather than in every snapshot.
