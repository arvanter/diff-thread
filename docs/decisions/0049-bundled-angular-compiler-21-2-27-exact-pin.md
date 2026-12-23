# Bundled Angular compiler: 21.2.27, exact pin

- **Status:** Accepted
- **Date:** 2026-12-12 (DT-004c).
- Partly superseded by [0084 Uses in Angular templates](0084-uses-in-angular-templates.md): templates are parsed with `preserveWhitespaces: true`

## Context and Problem Statement

**Why:** 21.2.27 is the newest release that runs on the Node versions in
use (DiffThread's CI on Node 20, local Node 22.19, another project on
Node 22); 22.x needs Node 22.22 or later. Re-run of the
DT-002 template check with this release on an Angular 14.3 app: 125 of
125 component templates parse with no error, and the 12 whose text holds
`@`, `{` or `}` outside interpolations give no control-flow block or
`@let`, so the older syntax is not misread with blocks on; their member
reads (2,333) and template-local reads (509) are told apart by the
compiler's own binder. The compiler has no peer dependency, so it
installs without `@angular/core`.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** component templates are parsed with `@angular/compiler`
21.2.27 (MIT), a dependency of `@diffthread/core` pinned exactly, imported
statically; never the reviewed repository's installed copy, which would
run package code from its `node_modules`. One fixed option set for every
template: the parser's defaults, with block (`@if`, `@for`) and `@let`
syntax on; no retry with other options. The exact pin makes the compiler
release part of DiffThread's own version, unlike ts-morph's range, since
a new parser release can read the same template differently. The
supported Node range follows the compiler's own, `^20.19.0 || ^22.12.0
|| >=24.0.0` (was `>=20`).
