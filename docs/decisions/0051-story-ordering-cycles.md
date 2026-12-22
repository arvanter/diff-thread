# Story ordering: cycles

- **Status:** Accepted
- **Date:** 2026-12-13 (DT-005).

## Context and Problem Statement

**Why:** a cycle that nothing outside reaches still needs a story, and
only one, or its changes would be lost or shown twice. Choosing the member
by declaration order, not by which one a walk meets first, keeps the
choice independent of edge and traversal order, and puts the cycle's
start where a reviewer reading the file top-down meets it first.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** resolves ROADMAP open question 1. Entry points are computed
over the strongly connected components of the links between changed
symbols (see "Story ordering: entry points, steps and via"). A component
that no link from another component reaches gives exactly one entry point:
its first member in symbol order, the same order used for every other
entry point. A link from a symbol back to itself, directly or through
unchanged code, is ignored, so a self-recursive symbol is still an entry
point. Inside a story the walk never revisits a symbol already in that
story: the edge back to it gets no step, and that edge is where the cycle
is broken. So `renderNode` ↔ `renderChildren` (the `cycle` fixture) is one
story starting at `renderNode`, declared first, with `renderChildren` one
level below it.
