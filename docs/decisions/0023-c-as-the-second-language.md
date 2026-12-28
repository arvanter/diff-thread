# C# as the second language

- **Status:** Accepted
- **Date:** 2026-11-30.

## Context and Problem Statement

**Why:** some of the codebases DiffThread is meant for hold C# projects
alongside the TypeScript ones, so a TypeScript-only tool leaves part of
their PRs unexplained. Naming the second language now means the analyser
seam and data model can be checked against a concrete case rather than a
hypothetical one. Same rules as TypeScript: static analysis only
(Roslyn), deterministic output, unresolvable references become unresolved
edges.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** C# is DiffThread's planned second language, after
TypeScript. M1 stays TypeScript-only; C# support lands in a later
milestone, not yet scheduled. The DT-002 spike measures its feasibility
(Q8) on a private C# repo before any C# work is planned.
