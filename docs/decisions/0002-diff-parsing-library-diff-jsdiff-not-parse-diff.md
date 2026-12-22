# Diff parsing library: `diff` (jsdiff), not `parse-diff`

- **Status:** Accepted
- **Date:** 2026-11-16.
- Partly superseded by [0014 Diff text contract: git-style extended unified diff; core parses headers](0014-diff-text-contract-git-style-extended-unified-diff-core-parses-headers.md): jsdiff parses only hunk bodies

## Context and Problem Statement

**Why:** keeps the parsing layer generic/VCS-agnostic on purpose, so
supporting a non-git source control tool later doesn't require replacing
the parser — only adding a new adapter package that produces the same
unified-diff text shape.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** use the `diff` npm package's `parsePatch` to turn raw
unified-diff text into `DiffHunk[]`, fed by a thin git-specific adapter in
`vcs-git` that only produces the raw text.
