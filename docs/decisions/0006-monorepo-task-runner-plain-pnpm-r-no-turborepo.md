# Monorepo task runner: plain `pnpm -r`, no Turborepo

- **Status:** Accepted
- **Date:** 2026-11-16.

## Context and Problem Statement

**Why:** three-to-four small packages don't need build caching yet;
revisit if the package count or build time grows enough to justify it.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** no Turborepo/Nx; `pnpm -r run <script>` is sufficient.
