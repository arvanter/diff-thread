# Affected: readers and writers of a changed property

- **Status:** Accepted
- **Date:** 2026-12-15 (DT-015).
- Supersedes part of [0046 Affected by a signature change](0046-affected-by-a-signature-change.md): readers and writers of a changed property, accessor or enum are flagged

## Context and Problem Statement

Not recorded.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** readers and writers of a changed property, accessor
or enum are callers too, so they are flagged. A constructor that assigns a
changed property is its caller, so the `new` sites are two hops away and
are flagged as well; see "Uses of properties, accessors and enums"
(DT-015, 2026-12-15).
