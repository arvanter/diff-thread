# CI runs the tests in shards of equal length

- **Status:** Accepted
- **Date:** 2026-12-26 (DT-014).
- Partly superseded by [0108 The tests run with one worker in CI](0108-the-tests-run-with-one-worker-in-ci.md): the number of workers is set to one instead of left to Vitest

## Context and Problem Statement

**Why:** every pull request waits for the test job on Windows, which had
grown to as much as 23 minutes, against 8 to 11 on ubuntu. GitHub's
runners have 2 processors for a private repo, and Vitest 2 takes one worker
fewer than there are processors, so the test files ran one after the other.

## Considered Options

**Rejected:**

- two workers on each runner: they would share the two processors with git
  and with Vitest itself, and one test of the page was already reported at
  up to 5.2 s on Windows, where a test may take 5 s before it fails;
- Vitest's own shards, which hold as many files each but not as much work:
  with four, the longest would have had 324 s of tests and the shortest
  110 s;
- a job for each package: `core` alone has more than half of the work, and a
  new package would have to be added by hand;
- larger runners: the same work costs about twice as much a minute;
- moving the temp folder to the runner's faster drive: the default one has a
  short 8.3 name (`RUNNER~1`), so every run checks that such paths work.

## Decision Outcome

**Decision:** the `test` job runs in 4 shards on `windows-latest` and in 2 on
`ubuntu-latest`, each a job of its own, and all of them have to pass. The
number of workers stays Vitest's own choice, which is one on these runners.

- **`vitest.shards.ts` shares the files out,** and `vitest.config.js` uses it.
  It lists the slow files with their seconds on the Windows runner and gives
  each file, slowest first, to the shard with the least work so far. Every
  other file counts as 2 seconds. The numbers only balance: a wrong one makes
  a shard longer, and never leaves a file out.
- **`packages/cli/test/ci-shards.test.ts` holds the promise:** each test file
  is in exactly one shard, each slow file is there, and `ci.yml` runs every
  shard of each system once, with a command that takes the shard's number
  from the matrix.
- **The command is `pnpm run test --shard=…`,** not `pnpm test --shard=…`:
  pnpm 9 takes the option of the short form for one of its own and stops.
- **A shard that fails doesn't stop the others** (`fail-fast: false`): one run
  shows every failure, and after a chance failure only that shard has to run
  again. A failing run costs a little more for it.
- **A run without `--shard`,** as `pnpm test` is, runs everything.

### Consequences

**Known limits:** each shard sets itself up again, which takes up to a
minute on Windows. The seconds are kept by hand: when one shard takes much
longer than the others, take new ones from its log.
