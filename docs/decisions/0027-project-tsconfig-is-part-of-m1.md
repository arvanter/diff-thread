# `--project <tsconfig>` is part of M1

- **Status:** Accepted
- **Date:** 2026-12-02 (DT-002).
- Partly superseded by [0116 The project is chosen from the changed files](0116-the-project-is-chosen-from-the-changed-files.md): which tsconfig is used without `--project`

## Context and Problem Statement

**Why:** neither repo measured fits "one root tsconfig": the Angular app's
root config pulls in specs, e2e and conflicting test typings, and the
monorepo has no root tsconfig at all (DT-002, Q4). This settles the
exception the M1 epic left open.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `diffthread analyze` takes `--project <path>` to choose the
tsconfig. The path is repo-relative and loaded at the same path in both
worktrees; if it is missing in either, analysis fails with a clear error.
Without the flag, the root `tsconfig.json` is used; if there is none,
analysis fails with a clear error that suggests `--project`. Wherever the
path appears in output it is repo-relative with forward slashes. A PR
spanning several tsconfigs in a monorepo stays out of M1.
