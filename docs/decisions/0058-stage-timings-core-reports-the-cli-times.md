# Stage timings: core reports, the CLI times

- **Status:** Accepted
- **Date:** 2026-12-14 (DT-007b).

## Context and Problem Statement

**Why:** timings are run-dependent and must never reach the Walkthrough
(see "No run-dependent data in the Walkthrough"); keeping the clock in the
CLI keeps core deterministic by construction.

## Considered Options

**Rejected:** `analyze()` timing itself: core must not read a clock at
all. The core lint now bans `performance` and `process.hrtime` next to
`Date`, and the CLI formatter files get the same determinism rules as
core, since their output is snapshot-tested byte for byte.

## Decision Outcome

**Decision:** `analyze()` takes an optional `onStage(stage)` callback,
called as each `AnalysisStage` starts (`cleanup` included, also after a
failure); the CLI's `--timings` flag records the clock at each call
(`CliDeps.now`, `performance.now()` in production) and prints one
`diffthread: timing <stage> <ms> ms` line per stage on stderr after a
successful run. A callback that throws on `cleanup` cannot stop the
checkouts being removed or replace the run's outcome: its error goes to
`onDiagnostic`.
