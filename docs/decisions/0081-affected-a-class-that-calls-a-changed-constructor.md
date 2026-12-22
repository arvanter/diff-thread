# Affected: a class that calls a changed constructor

- **Status:** Accepted
- **Date:** 2026-12-20 (DT-016).
- Supersedes part of [0046 Affected by a signature change](0046-affected-by-a-signature-change.md): from a changed constructor, a class caller passes the flag on only through its `call` edges

## Context and Problem Statement

Not recorded.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** from a changed constructor, a hop-1 caller that is
a class (a class declaration, or a variable holding a class expression,
`const Held = class extends X {}`) passes the flag on only through its
`call` edges: its `new` sites
and `super(...)` calls are flagged, and code that only names it in an
annotation, `instanceof` or another use is shown but not flagged (user
decision 1A, 2026-12-20); see "Inherited constructors: the class links to the constructor it runs" (DT-016, 2026-12-20).
