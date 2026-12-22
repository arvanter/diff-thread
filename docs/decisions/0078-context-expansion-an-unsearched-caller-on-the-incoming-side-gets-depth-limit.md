# Context expansion: an unsearched caller on the incoming side gets `depth-limit`

- **Status:** Accepted
- **Date:** 2026-12-20 (DT-016).
- Supersedes part of [0043 Context expansion: how the graph grows around a change](0043-context-expansion-how-the-graph-grows-around-a-change.md): the frontier also gives `depth-limit` to an unsearched symbol loaded on the incoming side

## Context and Problem Statement

Not recorded.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** the **Frontier** also gives `depth-limit` to an
unchanged symbol loaded on the incoming side that has a `call` or
`reference` edge to a searched symbol, was never searched, can be searched
and has no frontier entry yet, such as a subclass past the caller cap
loaded because it extends a shown one (user decision 2A, 2026-12-20);
see "Inherited constructors: the class links to the constructor it runs" (DT-016, 2026-12-20).
