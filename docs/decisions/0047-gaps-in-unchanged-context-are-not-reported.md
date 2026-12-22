# Gaps in unchanged context are not reported

- **Status:** Accepted
- **Date:** 2026-12-10 (DT-004b planning, user decision 9B).

## Context and Problem Statement

**Why:** a gap in code the PR doesn't touch is not something the reviewer
can act on, and listing every gap found while walking up to three hops out
would bury the ones in the change. The context is bounded and marked by
its frontier, so nothing is presented as complete that isn't.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** an explicit, scoped exception to "Honest about gaps":
unresolved edges that start in an unchanged context symbol are not
emitted, so `Walkthrough.unresolvedEdges` lists only gaps that start in
changed code, and `context.edges` holds only resolved edges.
