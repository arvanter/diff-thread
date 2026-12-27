# A pull request runs the tests it can affect

- **Status:** Accepted
- **Date:** 2026-12-26 (DT-062).

## Context and Problem Statement

**Why:** 22 of the last 30 merged pull requests changed only the page, the
command line, docs and notes for contributors, and still ran the tests of
`core` and `vcs-git`, which are about two thirds of the test time on Windows
and can't be affected by such a change.

## Considered Options

**Rejected:**

- choosing single test files, as Vitest's `--changed` does: packages use each
  other's build in `dist/`, and many tests read samples from disk, so it would
  miss tests;
- a job that works out which test jobs to start: it would need a job for
  itself and one more with a fixed name to require before a merge, to save
  the set-up of a few shards;
- `paths` filters in `ci.yml`: they skip a whole workflow, and a required
  check that never reports blocks the merge.

## Decision Outcome

**Decision:** on a pull request into `main`, the `test` job runs the tests of the packages
that the change can affect. A push to `main` runs every test.

| A change in                     | Runs the tests of    |
| ------------------------------- | -------------------- |
| `packages/web`                  | `web`, `cli`         |
| `packages/cli`                  | `cli`, `web`         |
| `packages/core`                 | `core`, `cli`, `web` |
| `packages/vcs-git`              | every package        |
| `docs/designs/design-system.md` | `web`, `cli`         |
| anything else in `docs/`        | none                 |
| `.changeset/`, `.claude/`       | none                 |
| `CLAUDE.md`, `CONTRIBUTING.md`  | none                 |
| any other path                  | everything there is  |

- **`vitest.affected.ts` holds the rules,** and `vitest.config.js` uses them
  when `ONLY_AFFECTED_TESTS` is `true`, which `ci.yml` sets for a pull request
  only. The log of each test job says which packages were chosen. `pnpm test`
  on your own machine runs everything.
- **A pull request into another branch runs everything:** GitHub doesn't
  start CI again when it is pointed at `main` later, where it may change more.
- **In doubt, everything runs:** for a path without a rule, and when the
  changed files can't be found out. They are what GitHub's merge commit
  changes compared with its first parent, and a moved file counts in both
  places.
- **When git itself doesn't work, the job fails.** A shard that ran everything
  while the others didn't would share the files out differently, and some
  would run in no shard.
- **`packages/cli/test/affected-tests.test.ts` guards the rules.** It looks for
  quoted names and paths of other packages and of docs in the files of each
  package, and fails when a change there wouldn't run the tests of that
  package, also when it is used through another package. A package's own tests
  always have to be among those that its rule names.
- **Every shard still runs,** on both systems and under the same name
  ([0101 CI runs the tests in shards of equal length](0101-ci-runs-the-tests-in-shards-of-equal-length.md)),
  and passes when it has no tests to run. So no check is ever missing.
- Lint, typecheck, build and the browser test run for every change.
- **A newer merge doesn't stop the run on `main`,** because that run is the one
  that is sure to hold every test. Only on a pull request does a newer push
  stop the run before it.

### Consequences

**Known limits:** a change in `core` saves next to nothing. When several
pull requests merge during one run on `main`, GitHub keeps only the newest
waiting, so not every merge gets a run of its own. The guard reads text: it doesn't see a path without quotes, such as `url(../x)` in CSS, a name
in a variable, or a bare `'docs'` in the few files it lists as naming a folder
of a made-up repo. A test that the rules leave out by mistake fails on `main`
after the merge.
