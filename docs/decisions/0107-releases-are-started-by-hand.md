# Releases are started by hand

- **Status:** Accepted
- **Date:** 2026-12-28 (DT-060).
- Partly superseded by [0109 npm trusts the release workflow, and there is no token](0109-npm-trusts-the-release-workflow-and-there-is-no-token.md): the workflow publishes without an npm token, and the first version of a package is published by hand
- Supersedes part of [0005 Release process: Changesets](0005-release-process-changesets.md): a maintainer makes the PR with the new versions and starts the publishing by hand

## Context and Problem Statement

**Why:** GitHub Actions may not open a pull request in this repo, and one
it opened would start no CI, so the required checks on `main` would never
report on it. A publish on every merge would also release before anyone
decides to.

## Considered Options

**Rejected:**

- letting Actions open pull requests, with a token of a person or an app to
  start CI: one more secret with write access to the repo;
- publishing on every merge into `main`.

## Decision Outcome

**Decision:** versions and changelogs still come from the changesets, in two
steps that a maintainer starts:

- **The versions:** `pnpm changeset version` on a branch, merged as an
  ordinary PR.
- **The publishing:** the Release workflow, started by hand on `main`. It
  publishes every version that is not on npm yet and pushes the tags. It runs
  only on `main`, in the `npm` environment, which holds the npm token, and
  the actions it uses are pinned to a commit.
