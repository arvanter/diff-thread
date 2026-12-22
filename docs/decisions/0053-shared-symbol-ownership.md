# Shared-symbol ownership

- **Status:** Accepted
- **Date:** 2026-12-13 (DT-005).

## Context and Problem Statement

**Why:** without it, a wrapper shared by many handlers is shown inside
whichever handler sorts first (DT-002 spike), and the rest of its
implementation with it. Counting stories, not callers, keeps a diamond
inside one story from counting and leaves a helper that only the shared
wrapper calls inside the wrapper's story.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** resolves the ownership half of ROADMAP open question 2. A
changed symbol reached by several stories is a full step in the first
story, in story order, that reaches it, and a `shared-ref` in every later
one, with `renderedInStoryIndex` pointing at that first story; the walk
does not continue past a `shared-ref`. A changed symbol that is not an
entry point and appears in three or more stories, in full or as a
`shared-ref`, under that plain rule gets a story of its own (user
decision 3A): these come first, in symbol order, then the entry-point
stories. Every other story then holds a `shared-ref` to it, even one that
comes earlier in the list, and the symbols it reaches are shown in full
in its story. In each story, a symbol reached again gets no step; an
own-story symbol of another story is a `shared-ref` to it; a symbol shown
in full earlier is a `shared-ref`; anything else is a full step.
