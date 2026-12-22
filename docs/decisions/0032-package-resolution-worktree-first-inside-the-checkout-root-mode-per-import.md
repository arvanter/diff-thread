# Package resolution: worktree first, inside the checkout root, mode per import

- **Status:** Accepted
- **Date:** 2026-12-04 (DT-003a).
- Supersedes part of [0025 Worktree dependencies come from the user's checkout](0025-worktree-dependencies-come-from-the-user-s-checkout.md): a `paths` alias can fall back to installed packages

## Context and Problem Statement

**Why:** sending every bare specifier to the checkout would analyse the
checkout's copy of `baseUrl` imports (common in Angular) instead of the
commit's; resolving above the repo would make the output depend on the
machine; and a dual ESM/CommonJS package got the wrong types without the
per-import mode (shown on the `package-import` fixture).

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** refines "Worktree dependencies come from the user's
checkout". A non-relative specifier from a worktree file is first
resolved in the worktree with every `node_modules` path hidden, so only
`paths`, `baseUrl` and `rootDirs` can match it; a `baseUrl` import of the
repo's own code therefore never resolves to the checkout's copy. A `#` subpath import never goes to the checkout. A specifier matched by a `paths` key whose targets find nothing falls back to the checkout's installed packages, as `tsc` falls back to `node_modules`, so patterns such as `"@angular/*": ["./node_modules/@angular/*"]` or a catch-all `"*"` still resolve packages; it never resolves to the checkout's own source, and when nothing is found it is an unresolved alias. A bare specifier still unresolved is resolved again from
the containing file's path in the checkout; following symlinks, the
result must lie under the checkout's `node_modules`. Every lookup, for
modules, type packages and the tsconfig and its `extends`, sees only the
two checkouts: a path outside them reads as missing, so a package above the
repo or next to the temporary checkouts gives the same result and warning
as one that is not installed. A symlink that leads outside the repo is
unresolved with its own warning. The resolution mode is
derived per import from the containing file's format and the import's
own syntax, as `tsc` 5.9 derives it, because ts-morph's resolution hook
gets no mode and would otherwise resolve ESM imports with `require`
conditions under `node16`/`nodenext`. This is not only a
`node16`/`nodenext` matter: since TypeScript 5.9 every file under
`node_modules` has a format under every module resolution, and under
`bundler` an `import x = require()` gets `require` conditions. Under a
`node16`-family `module` the file's format decides; under any other
`module` (such as `esnext` with `bundler`) a file is CommonJS only when
it is `.cjs`/`.cts` or its nearest `package.json` says
`"type": "commonjs"`, and then every import in it uses `require` unless
it carries a `resolution-mode` attribute or is an `import()` call under
`"module": "preserve"`; otherwise import syntax decides. DiffThread reads
that nearest `package.json` itself, as leniently as TypeScript does
(comments and trailing commas allowed), inside the two checkouts, the same way in the pre-program walk and in the program's
resolution hook, so an import resolves the same way in both (one
exception under Known limits). A name with no
import node (a module augmentation, a JSDoc `@import`, a
`/// <reference types>`) uses the file's default mode as
`tsc` 5.9 computes it, never its raw format, in the walk and in the
program alike; automatic type packages (`types` or every `@types`) get
no mode, as in `tsc`. Known limits: the hook gets import names, not import nodes, so when one file imports the same specifier in two modes (`import x = require('dual')` and `import('dual')`), both use the mode of the first import in the file; and TypeScript hands the type-reference hook bare names, so a `resolution-mode` attribute on a `/// <reference types>` is honoured in the walk but not in the program. The tsconfig itself is parsed through a host that
serves the worktree's `node_modules` paths from the checkout, so an
`extends` package config works; `typeRoots` under `node_modules` map to
the checkout and, when unset, default to every `node_modules/@types`
from the config's directory up to the checkout root.
