# Context depth: incoming depth 2, frontier symbols carry their location

- **Status:** Accepted
- **Date:** 2026-12-02 (DT-002).
- Partly superseded by [0043 Context expansion: how the graph grows around a change](0043-context-expansion-how-the-graph-grows-around-a-change.md): the total cap applies from the second hop only, which symbols are frontier, and the location is `FrontierEntry.line`
- Supersedes part of [0011 Context graph depth: asymmetric, bounded, frontier-marked](0011-context-graph-depth-asymmetric-bounded-frontier-marked.md): incoming depth is now 2

## Context and Problem Statement

**Why:** depth 2 cost ≤ 66 ms on the PRs measured, but added up to 42
callers around a single changed method, so it needs caps. The location
tells an M1 reader exactly where context was cut off, and is what a later
UI (M2) or MCP tool (M4) would expand from (DT-002, Q6).

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** incoming context goes to depth 2 by default (outgoing stays
3), within the per-symbol and total caps DT-004 sets. Every frontier
symbol carries its location: the repo-relative, forward-slash file path
(as in `SymbolId.filePath`) and the 1-based line of its declaration on the
head side (base side for a symbol that only exists in base). It is never
a worktree path, which would differ on every run. This is a new
Walkthrough field: a breaking change with a `SCHEMA_VERSION` bump and a
`docs/data-model.html` update in story 4. This settles the "whether
incoming depth goes to 2" part of "Context graph depth"'s **Open:** line;
cap values remain DT-004's.
