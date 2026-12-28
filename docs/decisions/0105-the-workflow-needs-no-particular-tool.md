# The workflow needs no particular tool

- **Status:** Accepted
- **Date:** 2026-12-28 (DT-060).
- Supersedes part of [0009 Review gate: 4 parallel reviewers, not 3](0009-review-gate-4-parallel-reviewers-not-3.md): the review is not tied to a tool, and its four perspectives are written down in the repo
- Supersedes part of [0036 Planning lives in GitHub Issues](0036-planning-lives-in-github-issues.md): the bookkeeping on the board is not tied to a tool
- Supersedes part of [0083 Decisions: one MADR record each, with an index and an archive](0083-decisions-one-madr-record-each-with-an-index-and-an-archive.md): when the index, a record and the archive are read is not tied to the commands of a tool

## Context and Problem Statement

**Why:** the repo is going public, and its guides sent contributors to a
private plugin for the issue templates, the review and the changes of
status. Someone from outside could not open it.

## Considered Options

**Rejected:** making the plugin public with the repo, which would tie the
project to one tool and to the care of a second repo.

## Decision Outcome

**Decision:** everything a contributor needs is in this repo or on GitHub,
and no guide here names or needs a workflow plugin. Older records may still
mention one.

- `CONTRIBUTING.md` holds the stages and how an issue changes status.
- `docs/REVIEWING.md` holds what a review looks for, the severities and
  what to try by hand.
- A person may still use a tool of their own. Its settings stay out of git:
  `.claude/workflow.md` is ignored.
