# npm trusts the release workflow, and there is no token

- **Status:** Accepted
- **Date:** 2026-12-28.
- Supersedes part of [0107 Releases are started by hand](0107-releases-are-started-by-hand.md): the workflow publishes without an npm token, and the first version of a package is published by hand
- Supersedes part of [0005 Release process: Changesets](0005-release-process-changesets.md): publishing needs no `NPM_TOKEN` secret

## Context and Problem Statement

**Why:** npm ends direct publishing with an access token in January 2027
(<https://docs.npmjs.com/about-access-tokens>). A stored token could also be
stolen, and would have to be renewed.

## Considered Options

**Rejected:** a token that may only stage a version, which a maintainer then
approves on npm: still a stored secret. Also one job that builds and
publishes, because every build tool and install script could then publish too.

## Decision Outcome

**Decision:** npm trusts the Release workflow of this repo in the `npm`
environment (trusted publishing), for each of the three packages. It
needs npm 11.5.1, which comes with Node 24.

- **Two jobs:** the first builds and packs the packages, and may not publish.
  The second may, and only sends those files to npm and tags the versions. It
  installs nothing.
- **A new package:** a maintainer publishes its first version by hand, from an
  up-to-date `main`, because the trust is set on the page of a package that
  exists. Started after that, the workflow finds nothing to publish and adds
  the tags.

### Consequences

**Known limits:** the publishing itself is first tried with the second
release, and npm checks the settings only then.
