# Ref resolution is pinned to the commit graph

- **Status:** Accepted
- **Date:** 2026-11-30 (DT-001b review gate).

## Context and Problem Statement

**Why:** the same refs on the same commit graph must always give the same
commits. git doesn't document its choice among several merge-bases as
stable.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** refs that depend on the reflog or the clock (`HEAD@{1}`,
`main@{yesterday}`, `@{-1}`) are rejected; `@{upstream}` and
`@{push}` are allowed. When base and head have several merge-bases
(criss-cross merges), the lowest SHA by code point is used.
