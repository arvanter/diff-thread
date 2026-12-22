# Package naming: unscoped CLI, scoped libraries

- **Status:** Accepted
- **Date:** 2026-11-16.

## Context and Problem Statement

**Why:** ergonomics for the primary consumer-facing artifact (the CLI)
without giving up scoping for internal libraries.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** CLI publishes as `diffthread` (unscoped, so `npx diffthread`
works with no scope); libraries publish as `@diffthread/core` and
`@diffthread/vcs-git`.
