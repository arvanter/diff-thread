# npm trusts the release workflow, and there is no token

- **Status:** Accepted
- **Date:** 2026-12-28.
- Supersedes part of [0107 Releases are started by hand](0107-releases-are-started-by-hand.md): the workflow publishes without an npm token, and the first version of a package is published by hand

## Context and Problem Statement

**Why:** npm ends direct publishing with an access token in January 2027
(<https://docs.npmjs.com/about-access-tokens>). A stored token could also be
stolen, and would have to be renewed.

## Considered Options

**Rejected:** a token that may only stage a version, which a maintainer then
approves on npm: still a stored secret.

## Decision Outcome

**Decision:** npm trusts the Release workflow of this repo in the `npm`
environment (trusted publishing), for each of the three packages. The job
runs on Node 24, for the npm version this needs.

- **A new package:** a maintainer publishes its first version by hand, from an
  up-to-date `main`, because the trust is set on the page of a package that
  exists.

### Consequences

**Known limits:** the workflow is first tried with the second release, and
npm checks the settings only then.
