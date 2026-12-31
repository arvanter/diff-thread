# VcsAdapter types have to fit, not be identical

- **Status:** Accepted
- **Date:** 2026-12-31.
- Supersedes part of [0021 VcsAdapter contract: strict typing, abort and cleanup semantics](0021-vcsadapter-contract-strict-typing-abort-and-cleanup-semantics.md): how closely the types of `@diffthread/vcs-git` have to match core's

## Context and Problem Statement

**Why:** the CLI checked at compile time that the types of `@diffthread/vcs-git`
and core were identical. The two packages describe the same contract, each for
its own use, and an adapter that needs less than core gives, or gives more than
core needs, is no mistake.

## Considered Options

**Rejected:** identical types with an exception for each adapter that differs,
because that leaves two rules.

## Decision Outcome

**Decision:** the types may differ as long as an adapter can be used where core
asks for a `VcsAdapter`. The CLI has no check of its own for that: giving the
adapter to core is one, because the members are function-typed properties, whose
parameters are checked strictly.

### Consequences

**Known limits:** when core adds an optional setting that an adapter doesn't know,
the build says nothing, and the adapter ignores the setting.
