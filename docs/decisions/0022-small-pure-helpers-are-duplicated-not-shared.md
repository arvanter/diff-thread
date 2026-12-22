# Small pure helpers are duplicated, not shared

- **Status:** Accepted
- **Date:** 2026-11-30 (DT-001c).

## Context and Problem Statement

**Why:** vcs-git depends on nothing in DiffThread, which keeps the VCS
boundary a package boundary. A shared package would be a fourth published
package with its own releases, for one 14-line function. Revisit when
several such helpers exist: a dependency-free `@diffthread/shared` holding
only pure helpers (no git, no ts-morph, no core types) is the expected
shape.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `compareCodePoints` exists in both `@diffthread/vcs-git` and
`@diffthread/core` (`src/util/`), each with its own test. There is no
shared package.
