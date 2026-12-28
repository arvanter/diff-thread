# Details of a private project are made generic

- **Status:** Accepted
- **Date:** 2026-12-28 (DT-060).
- Supersedes part of [0085 The repo moved to `arvanter/diff-thread` with a rewritten history](0085-the-repo-moved-to-arvanter-diff-thread-with-a-rewritten-history.md): an accepted record may also be edited to make a detail generic that could identify a private project

## Context and Problem Statement

**Why:** the repo is going public, and some accepted records described the
private projects the tool is measured on: exact versions, counts and a path.
None of that is a name, so no rule allowed taking it out.

## Considered Options

**Rejected:** a new record for each of them, which would leave the old text
in the index's own folder.

## Decision Outcome

**Decision:** in an accepted record, a detail that could help to identify a
private project may be left out or made generic, such as "an older Angular
app" for its exact version. What was decided and why stays the same, and so
do timings and measurements that point to nobody.

### Consequences

**Known limits:** the old text stays in the git history.
