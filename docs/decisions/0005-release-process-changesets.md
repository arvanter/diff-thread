# Release process: Changesets

- **Status:** Accepted
- **Date:** 2026-11-16.
- Partly superseded by [0107 Releases are started by hand](0107-releases-are-started-by-hand.md): a maintainer makes the PR with the new versions and starts the publishing by hand
- Partly superseded by [0109 npm trusts the release workflow, and there is no token](0109-npm-trusts-the-release-workflow-and-there-is-no-token.md): publishing needs no `NPM_TOKEN` secret

## Context and Problem Statement

**Why:** standard for OSS TypeScript monorepos with multiple published
packages (`@diffthread/core`, `@diffthread/vcs-git`, `diffthread`); keeps
changelogs honest without manual bookkeeping.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** contributors add a changeset describing their change; CI
opens a "Version Packages" PR and publishes to npm on merge.

## More Information

**Note:** requires an `NPM_TOKEN` secret to be added to the GitHub repo
before the release workflow can actually publish — not something that
can be set up from the local scaffold.
