# The tests run with one worker in CI

- **Status:** Accepted
- **Date:** 2026-12-28 (DT-060).
- Supersedes part of [0101 CI runs the tests in shards of equal length](0101-ci-runs-the-tests-in-shards-of-equal-length.md): the number of workers is set to one instead of left to Vitest

## Context and Problem Statement

**Why:** GitHub's runners have 2 processors for a private repo and 4 for a
public one. Vitest takes one worker fewer than there are processors, so the
day the repo goes public the tests would run three files at once instead of
one. One test of the page already came close to its time limit on Windows,
and a required check that fails by chance blocks every pull request.

## Considered Options

**Rejected:** leaving it to Vitest and watching the first runs, which tries
it out on the required checks.

## Decision Outcome

**Decision:** `ci.yml` sets one worker for the `test` job, through
`VITEST_MIN_FORKS` and `VITEST_MAX_FORKS`. On your own machine Vitest still
chooses.

### Consequences

**Known limits:** the larger runners leave processors unused. More workers
are for a change of its own, measured on the public runners.
