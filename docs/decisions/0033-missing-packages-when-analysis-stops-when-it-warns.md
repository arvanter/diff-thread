# Missing packages: when analysis stops, when it warns

- **Status:** Accepted
- **Date:** 2026-12-04 (DT-003a).

## Context and Problem Statement

**Why:** a checkout with no packages installed would produce a
walkthrough full of false gaps, so stopping is more honest; a single
unresolved package in an installed checkout is a real, reportable gap,
not a reason to stop. Yarn Plug'n'Play repos have no `node_modules`, so
they land on the install error (TypeScript can't resolve PnP).

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** after each side's program is built, an unresolved import
that the checker resolves anyway through an exact ambient module (`declare module 'virtual-mod'`) is not a gap. A pattern ambient module (`declare module '*'`, `'@company/*'`) never clears a missing package, so a catch-all declaration can't hide one or the install error. If an import an install could fix remains (a
package, a tsconfig `types` package, a Node built-in without
`@types/node`, a package found only above the repo) and no `node_modules`
directory exists from the tsconfig's directory up to the checkout root,
analysis stops with "dependencies are not installed in your checkout",
listing the first five packages in code-point order. A missing `extends`
package gives the same error then, or names the package when other
packages are installed. Otherwise every gap becomes one entry in
`metadata.warnings`, per package name (not deep path) and reason, with
the sides it occurs on, sorted by code point. Unresolved `paths` aliases
and `#` subpath imports get their own wording and never trigger the
install error, because installing wouldn't fix them. `metadata.project`
records the tsconfig analysed, repo-relative with forward slashes; both
`project` is a new required field, so `SCHEMA_VERSION` goes to `0.3.0` (pre-1.0: a breaking change bumps the minor).
