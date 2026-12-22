# Context expansion: a setter-only accessor can get `depth-limit`

- **Status:** Accepted
- **Date:** 2026-12-15 (DT-015).
- Supersedes part of [0043 Context expansion: how the graph grows around a change](0043-context-expansion-how-the-graph-grows-around-a-change.md): a setter-only accessor is searched, so it can get `depth-limit`

## Context and Problem Statement

Not recorded.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** a setter-only accessor is searched like any other
member, since writes link to it, so it can get `depth-limit`; see "Uses of
properties, accessors and enums" (DT-015, 2026-12-15).
