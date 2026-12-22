# Bundled TypeScript: 5.9 through ts-morph 27

- **Status:** Accepted
- **Date:** 2026-12-05 (DT-009).

## Context and Problem Statement

**Why:** the reviewed repositories use TypeScript 5.9; on 5.5,
5.6–5.9 tsconfig options were config errors. ts-morph 28 (TypeScript
6.0) was rejected for now: 6.0 changes defaults that 5.9 repositories
rely on (`types` defaults to `[]`, `target`, `module` and
`moduleResolution` default to the latest standard and `bundler`, and
`baseUrl` and `moduleResolution: node10` are deprecation errors).
Measured on the same machine, old and new runs alternating: repo A
(`backend/tsconfig.json`) 4.6 s → 5.0 s (+9%), repo B
(`tsconfig.app.json`) 4.6 s → 4.8 s (+4%) (medians of
three warm runs), with the same files and no warnings before or after.
The extra time is TypeScript 5.9's own: in an earlier run, the old
resolution code on 5.9 took the same time.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** DiffThread reads every repository with the TypeScript
bundled in ts-morph: 5.9.2, through `ts-morph` `^27.0.2` (was 5.5.2
through ts-morph 23). The range is kept, not pinned, so patch releases
come in for free; the resolved ts-morph release is therefore part of the
input, like the installed packages: the same commits, packages and
ts-morph release give the same output. Known limit: a repository on a
much older or newer TypeScript is read with 5.9, so a tsconfig option
newer than 5.9 stops the run with "could not be read", and resolution or
parsing can differ from the repository's own compiler. Reading such
repositories with a matching compiler is a later add-on (ROADMAP.md).
Forced change: `ts.getModeForUsageLocation` now takes a full
`SourceFile` and, under `bundler`, reads its `fileName`, so passing only
`{ impliedNodeFormat }` crashed. DiffThread passes a copy of the real
file whose format is set only under a `node16`-family `module`, so
TypeScript never reads its internal `package.json` scope, and applies
the `"type": "commonjs"` rule itself (see "Package resolution"). The
legacy `resolveModuleNames`/`resolveTypeReferenceDirectives` hooks are
unchanged in ts-morph 27 and TypeScript 5.9 still calls them. No existing
test expectation changed.
