# Affected by a signature change

- **Status:** Accepted
- **Date:** 2026-12-11 (DT-004b).
- Partly superseded by [0080 Affected: readers and writers of a changed property](0080-affected-readers-and-writers-of-a-changed-property.md): readers and writers of a changed property, accessor or enum are flagged
- Partly superseded by [0081 Affected: a class that calls a changed constructor](0081-affected-a-class-that-calls-a-changed-constructor.md): from a changed constructor, a class caller passes the flag on only through its `call` edges

## Context and Problem Statement

**Why:** the reviewer of a signature change needs to see which untouched
code calls it, directly or one call removed; a caller that only uses S's
type in an annotation is affected, but its own callers are not.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** resolves ROADMAP open question 4. From each
`signature-changed` symbol S, computed on the final graph and separately
from the distances: its unchanged callers as S's incoming search shows them
(hop 1, any kind), and their unchanged callers as their own searches show
them (hop 2, only through hop-1 callers reached by `call` or `reference`).
Every unchanged symbol reached gets `affectedBySignatureChange: true`,
even one that is closer to another changed symbol. A path through a changed
symbol stops there, since that symbol was edited along with S. Out-chain
edges never count, and callers hidden by a cap are counted in
`hiddenCallers`, not flagged.
