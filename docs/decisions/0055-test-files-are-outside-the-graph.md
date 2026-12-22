# Test files are outside the graph

- **Status:** Accepted
- **Date:** 2026-12-13 (DT-006).
- Supersedes part of [0041 Change graph edges: what is repo code, and how a target is classified](0041-change-graph-edges-what-is-repo-code-and-how-a-target-is-classified.md): a test file is external too
- Supersedes part of [0044 Caller search: the reference search proposes, the walk decides](0044-caller-search-the-reference-search-proposes-the-walk-decides.md): a reference in a test file is never a candidate

## Context and Problem Statement

**Why:** tests calling changed code are not part of the change a reviewer
reads, and as callers they used up the per-symbol caller cap of 5 that
production callers need.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** a file the test rule matches (see "Mechanical and test
buckets") is external to the change graph, as package code is (user
decision 2A): no edge goes into it, no caller is found in it, and a
template's user class in it gives no edge, whether the test changed or
not. The rule is checked on the head-side path, the one symbols are named
by and the bucket routes by, so a file renamed into a test name is a test
on both sides and one renamed out of it is code on both. One check, in
`TargetSide`'s external test, serves the walk and the caller search.
`buildChangeGraph` throws, as a pipeline bug, when a change it is given
is in a test file.

### Consequences

**Known limits:** production code calling into a test file gets no edge;
an `any`-typed call chain rooted in a test-file declaration gives no edge,
as one rooted in a package does; an untyped re-export hop through a test
file reads as `dependency-import-unresolved`, not `unresolved-import`.
