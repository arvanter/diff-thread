# Context caps: measured values

- **Status:** Accepted
- **Date:** 2026-12-11 (DT-004b).
- Partly superseded by [0062 Context caps: re-measured with property and enum uses](0062-context-caps-re-measured-with-property-and-enum-uses.md): the total cap no longer rests on leaving 90% of PRs uncut
- Supersedes part of [0011 Context graph depth: asymmetric, bounded, frontier-marked](0011-context-graph-depth-asymmetric-bounded-frontier-marked.md): the open cap values: the caller cap is 5 and the total cap 200

## Context and Problem Statement

**Why:** measured on 13 merged PRs from two of the DT-002 spike's repos
(an Angular app and a Node backend with a web front end; 1 to 67 changed
symbols each), running the stages up to `buildChangeGraph` with no caps.
Of 244 caller searches, half found no unchanged caller, the 95th
percentile was 2 and the largest 31; the caller cap is that 95th
percentile rounded up to a multiple of 5. With the caller cap at 5, the
context held 2 to 212 symbols per PR, 179 or fewer on 12 of the 13; the
total cap is the smallest multiple of 25 that leaves at least 90% of the
PRs uncut. The whole stage took at most 1.6 s per PR, the slowest single
search 0.47 s (the first on a side, which builds the language service),
so walking every candidate costs little.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `CALLER_CAP` = 5 callers per searched symbol and
`TOTAL_CAP` = 200 context symbols, constants in
`context-expansion.ts`, not options.
