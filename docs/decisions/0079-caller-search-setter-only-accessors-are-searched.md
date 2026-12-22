# Caller search: setter-only accessors are searched

- **Status:** Accepted
- **Date:** 2026-12-15 (DT-015).
- Supersedes part of [0044 Caller search: the reference search proposes, the walk decides](0044-caller-search-the-reference-search-proposes-the-walk-decides.md): reading or writing a property or accessor, or using an enum, gives an edge, and setter-only accessors are searched

## Context and Problem Statement

Not recorded.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** reading or writing a class property or an accessor,
or using an enum, gives an edge, so the first known limit no longer holds;
setter-only accessors are searched, and a plain data property's search
finds its readers. See "Uses of properties, accessors and enums" (DT-015,
2026-12-15).
