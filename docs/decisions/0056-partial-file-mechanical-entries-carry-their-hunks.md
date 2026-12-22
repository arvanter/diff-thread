# Partial-file mechanical entries carry their hunks

- **Status:** Accepted
- **Date:** 2026-12-14 (DT-007a).
- Supersedes part of [0054 Mechanical and test buckets](0054-mechanical-and-test-buckets.md): formatting-only, not-in-project and outside-declarations entries list the lines they cover

## Context and Problem Statement

**Why:** a file that is both a story step and a mechanical entry must say
which lines are which, or the reader sees the same file twice with
nothing to tell the parts apart; with every changed line in exactly one
step or entry, the output alone can be checked line by line.

## Considered Options

**Rejected:** line ranges instead of hunks (a second line-numbering rule
next to the one the stages share); folding import edits into the story
step of the file (an import is not a symbol's change, and the step would
claim lines it does not own).

## Decision Outcome

**Decision:** a `MechanicalChange` whose reason is `formatting-only`,
`not-in-project` or `outside-declarations` carries `hunks`: the hunks, or
slices of hunks, of the file it covers (user decisions 1B and 2A, the
same `DiffHunk` slices a story step carries). These are the reasons the
mapper gives line by line, so they can cover part of a file.
`not-in-project` is one of them because "in the program" is decided per
side: a file moved into the tsconfig's `include` with edits, or a linked
template's slices no class claims, puts some lines in a story and the
rest in `not-in-project`. An entry that stands for a file diff with no
hunks (an empty added file, a mode change, a binary) has `hunks: []`;
when git gives one path two diffs (a type change), that holds per diff. The whole-file
reasons (`lockfile`, `generated`, `rename-or-move`, `config`) never carry
`hunks`: the whole file is the answer, and a lockfile's hunks would bloat
the JSON. `hunks` is sorted by `newStart`, then `oldStart`, `newLines` and
`oldLines`; the slices of one entry never share all four. Text files
outside the program (README, JSON, HTML) carry their hunks too.
`SCHEMA_VERSION` goes to 0.11.0.
