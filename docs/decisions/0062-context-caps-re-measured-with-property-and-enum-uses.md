# Context caps: re-measured with property and enum uses

- **Status:** Accepted
- **Date:** 2026-12-15 (DT-015).
- Supersedes part of [0048 Context caps: measured values](0048-context-caps-measured-values.md): the total cap no longer rests on leaving 90% of PRs uncut

## Context and Problem Statement

**Why:** the stages up to `orderStories` ran without and with the links of
"Uses of properties, accessors and enums" on 116 merged PRs from an Angular
app, a Node backend with a web front end, and DiffThread's core.

- **Caller cap:** the 95th percentile of unchanged callers per search is 2
  both without and with the links (10,905 and 11,811 searches), which rounds
  up to 5.
- **Total cap:** the old rule, the smallest multiple of 25 that leaves 90%
  of PRs uncut, gives 875 with the links. The sample causes most of that: it
  gives 800 without them, because this sample has far larger PRs than the
  first. On the 83 PRs of at most 67 changed symbols, the first sample's
  range, it gives 325 without and 375 with the links. The same number of PRs
  hit the cap of 200 either way (42), and a context several times larger is
  more than a reviewer reads, so the cap stays.
- **Stories:** 2,979 became 2,337, and single-step stories fell from 1,481 to
  841 (property 610 to 132, enum 82 to 53, other 789 to 656). Own stories
  for properties went from 0 to 44 and for enums from 5 to 50, all but 2 of
  the new ones in PRs of more than 67 changed symbols.
- **Affected and gaps:** symbols flagged as affected by a signature change
  rose from 1,441 to 2,263. Unresolved references stayed at 657.
- **Time:** the stage's median was 0.9 s both ways and its largest 9.3 s
  without and 8.7 s with the links. Four PRs, of 388 to 1,402 changed
  symbols, took over 5 s with the links, three of them also without. The
  slowest single search took 0.9 s.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `CALLER_CAP` stays 5 and `TOTAL_CAP` stays 200 (user decision,
2026-12-15). A symbol that three or more stories use still gets its own
story, placed first, properties and enums included (user decision,
2026-12-15).
