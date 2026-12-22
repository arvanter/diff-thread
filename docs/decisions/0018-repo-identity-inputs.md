# Repo identity inputs

- **Status:** Accepted
- **Date:** 2026-11-21 (DT-001a review gate).

## Context and Problem Statement

**Why:** both are inputs the user controls, and the alternatives either
lose information (a constant id) or invent a canonical URL the user never
configured. Being explicit about it keeps the determinism guarantee
honest: same commits _and_ same repo identity give the same output.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:**

- `RepoRef.id` is the first non-blank of: the `repoId` option (CLI
  `--repo-id`), the primary remote as `host/owner/repo`, then the
  repository top level's directory name. If all three are blank (e.g. a
  repo at a drive root with no remote), analysis fails with a clear
  error.
- The directory-name fallback is **deliberately location-dependent**:
  two clones in differently named folders produce different ids, and so
  different JSON. Hosts that need location-independent output pass a
  repo id.
- `RepoRef.remoteUrl` is the remote URL **as configured** (after the
  user's `url.insteadOf` rewrites), with credentials, query string and
  fragment stripped. SSH and HTTPS clones, or different rewrites, give
  different values. The remote configuration counts as input; `id` is
  the stable key, and is lowercased because the major hosts treat repo
  paths case-insensitively.
