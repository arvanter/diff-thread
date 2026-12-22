# Diff text contract: git-style extended unified diff; core parses headers

- **Status:** Accepted
- **Date:** 2026-11-21.
- Supersedes part of [0002 Diff parsing library: `diff` (jsdiff), not `parse-diff`](0002-diff-parsing-library-diff-jsdiff-not-parse-diff.md): jsdiff parses only hunk bodies

## Context and Problem Statement

**Why:** jsdiff 7's `parsePatch` silently drops git's extended headers —
pure renames, binaries and empty files vanish or merge into the next
file's entry (verified 2026-11-21). A format is not a VCS, so parsing it in
core keeps the boundary intact while keeping one text stream as the single
source of truth.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** the adapter contract is git-style extended unified diff text
(the format `git diff` emits, and `hg`/`svn`/`jj` emit with `--git`).
Core's `parseDiff` splits it per file at `diff --git`, reads the extended
headers itself (new/deleted file mode, rename from/to, binary, C-quoted
paths), and uses jsdiff only to parse each file's hunk bodies. This
refines "Diff parsing library: `diff` (jsdiff)" above — jsdiff stays, for
hunks.
