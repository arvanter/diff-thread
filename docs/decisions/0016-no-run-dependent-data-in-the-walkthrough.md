# No run-dependent data in the Walkthrough

- **Status:** Accepted
- **Date:** 2026-11-21 (DT-001a review gate).

## Context and Problem Statement

**Why:** "same input, same output" has to hold byte for byte so that
Walkthroughs can be snapshot-tested, diffed and cached. The removal was
decided in the M1 epic but recorded only there and deferred to DT-007,
so the scaffold's `startedAt` stayed in the code. Recording the decision
here keeps it from coming back.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** the Walkthrough, `metadata` included, carries nothing that
varies between two runs on the same commits: no timestamps (`startedAt`),
no stage timings, no dirty-checkout notice, no cleanup failures. Those go
to stderr through `analyze()`'s `onDiagnostic` (and, in DT-007, the CLI's
`--timings`). `metadata.startedAt` and `metadata.timings` were removed in
schema 0.2.0 (DT-001a). **Do not add them back**, or any other wall-clock
or per-run field. A reviewer seeing one should treat it as a determinism
bug.
