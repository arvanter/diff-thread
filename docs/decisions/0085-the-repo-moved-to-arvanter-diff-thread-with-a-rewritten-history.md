# The repo moved to `arvanter/diff-thread` with a rewritten history

- **Status:** Accepted
- **Date:** 2026-12-22 (DT-026).
- Supersedes part of [0083 Decisions: one MADR record each, with an index and an archive](0083-decisions-one-madr-record-each-with-an-index-and-an-archive.md): an accepted record may also be edited to remove a private name, or to correct an issue number or link that a repository move changed
- Partly superseded by [0106 Details of a private project are made generic](0106-details-of-a-private-project-are-made-generic.md): an accepted record may also be edited to make a detail generic that could identify a private project

## Context and Problem Statement

**Why:** what happens to the git history had to be settled before the repo
can go public. The issues were recreated in the new repo with new numbers,
so an old number in an accepted record points at nothing, or later at
another issue, and [0083 Decisions: one MADR record each, with an index and an archive](0083-decisions-one-madr-record-each-with-an-index-and-an-archive.md)
allowed no edit to fix it.

## Considered Options

**Rejected:** rewriting the history of the old repo in place, and
transferring the issues instead of recreating them. Neither gives the new
repo a clean start.

## Decision Outcome

**Decision:** the repo is `arvanter/diff-thread`, and its history starts
from a rewritten one.

- **The names.** The org `Stones-Projects` was renamed `arvanter`. The old
  repo, `Stones-Projects/diffthread`, is now `arvanter/diffthread-archive`,
  private and read-only. It keeps every PR from before the move, and merge
  commits from before the move name them as `arvanter/diffthread-archive#N`.
- **The history** was rewritten once, before the move, and the new repo
  starts from it.
- **`main` was seeded by one direct push,** because an empty repo has no
  branch to open a PR against. It was a one-time exception: every change
  since goes through a PR.
- **The issues** were recreated with new numbers. Their project IDs (`DT-`,
  `EP-`, `DS-`) didn't change.
- **Editing an accepted record.** Besides its status list and the path of a
  link to an archived record, an accepted record may be edited only to
  remove a private name for privacy, or to correct an issue number or link
  that a repository move changed. The meaning stays the same. Any other
  change is still a new record. An org or repo name that was true when a
  record was written stays, unless it is private, so
  [0036 Planning lives in GitHub Issues](0036-planning-lives-in-github-issues.md)
  keeps the old org.

### Consequences

**Known limits:** a commit hash from before the move doesn't exist in the
new repo. A clone from before the move holds the old history, so its owner
clones again and never pushes its branches to the new repo.
