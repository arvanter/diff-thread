# Architecture

## Principles

See the project brief / README for the full list. The two that shape
every design choice below:

1. **Deterministic.** No LLM anywhere in the pipeline. Same input, same
   output, always.
2. **Honest about gaps.** A call that can't be resolved statically becomes
   an unresolved `Edge` with a reason — never a guess, never silently
   dropped.

## Packages

```
packages/
  vcs-git/   git adapter: worktree checkout, raw diff text. The only
             package that knows "git" exists. Depends on nothing in
             DiffThread.
  core/      data model + analysis pipeline. Defines the VcsAdapter
             type; does NOT depend on vcs-git (devDependency only, for
             fixture tests). No CLI or UI code.
  cli/       (npm name: diffthread) composition root: constructs the
             git adapter and passes it to core.analyze(). Commander-based
             argument parsing + Walkthrough formatting (JSON / terminal
             text) + the local server that `diffthread view` runs. No
             analysis logic of its own.
  web/       the page `diffthread view` serves: Vite + React, built to
             static files that the CLI's build copies into its own
             package. Private; never published on its own.
```

### Why `vcs-git` is a separate package

Originally planned as `core/src/vcs/`. Pulled out into its own package
during planning so the git/non-git seam is a **package boundary**, not
just an internal convention someone could accidentally blur. The
dependency is inverted: `core` defines a `VcsAdapter` type
(`resolveRevisions`, `getUnifiedDiff`) and `analyze()` receives an
implementation; `vcs-git` matches that type structurally without
importing `core`, and `cli` wires the two together. A future
`@diffthread/vcs-<other>` package implements the same type and nothing in
`core` changes.

### Why the CLI is thin

`@diffthread/cli` (published as `diffthread`) is presentation only. It
parses arguments with `commander` and renders the `Walkthrough` that
`core.analyze()` returns — as JSON or as readable terminal text. It owns
terminal-specific concerns (such as saying what a long analysis is doing)
because that's inherently a presentation concern, not an analysis one. It
never touches ts-morph, git, or the diff parser directly.

`diffthread view` makes the CLI host a local server too. That is still
presentation: core's `buildReviewPackage()` does the analysis, and the
server hands the browser the page and the package.

### How the page gets into the CLI, and the order of the build

The CLI depends on `@diffthread/web` as a dev dependency only,
so `pnpm build` builds the page first; the CLI's build then runs
`tsc -b` and `scripts/copy-page.js`, which replaces `dist/page/` with the
page's `dist/`. The published `diffthread` package holds `dist` only
(its `files`), so the page ships inside it and nothing is fetched at run
time.

- **Project references** (`tsconfig.json` `references`) wire up build
  order between packages (`vcs-git` before `core` before `cli`) so
  `tsc -b` at the root builds everything in dependency order.

Reviewed code is only ever shown as text: lint bans every way of
rendering raw HTML in `packages/web/src`.

How such a component is written is in
`packages/web/README.md`.

Text from the reviewed change (names, paths, refs, messages) is shown
through `SourceText`, or `visible()` in a label, and a line of code through
`segmentsOf` (`code/line-text.ts`). See DECISIONS.md, "How the page shows
reviewed text" and "The code panel".

## What the packages hand each other

Defined in `packages/core/src/types/`, one file per concept
(`repo.ts`, `symbol.ts`, `diff.ts`, `file-diff.ts`, `side.ts`,
`source-position.ts`, `edge.ts`, `edge-uses.ts`, `unresolved-reason.ts`,
`symbol-ranges.ts`, `context-symbol.ts`, `frontier.ts`, `context-graph.ts`,
`step.ts`, `story.ts`, `mechanical-change.ts`, `test-change.ts`,
`unresolved-test-import.ts`, `fact.ts`, `walkthrough.ts`, the review package's `left-out-reason.ts`,
`file-code.ts`, `set-aside-file.ts` and `review-package.ts`, and
the runtime-only `vcs-adapter.ts`). The Walkthrough is treated as a versioned
public contract — see `SCHEMA_VERSION` in `schema-version.ts`; bump it on
any breaking change to a type it reaches.

### VCS boundary

The adapter contract is **git-style extended unified diff text** — a
format, not a VCS (`hg`, `svn` and `jj` emit it with `--git`).

A future non-git source only needs to produce the
same text format. No `core/src` file imports `@diffthread/vcs-git` — it's
not even a runtime dependency — and nothing past `parseDiff` knows git
exists; `SymbolId.repoId` and `RepoRef` are the only VCS-adjacent concepts
visible below this line, and they're repo-identity concepts, not git
concepts.

### Core types

Core has two entry points. The root one, `@diffthread/core`, holds
everything, so it loads ts-morph and Node modules. The second,
`@diffthread/core/types`, is `packages/core/src/types/`: types, constants
and pure helpers, with no import from outside that folder. The page imports
core through the second only. Lint reports any other import of core in
`packages/web/src`, and `core-types-bundle.test.ts` bundles the whole entry
point with Vite and fails when anything else comes with it. See
DECISIONS.md, "The page imports only core's types".

## Testing

CI splits all Vitest files, of every package, into shards, which
`vitest.shards.ts` fills by how long each file takes (DECISIONS.md, "CI runs
the tests in shards of equal length"). On a pull request into `main` they hold only
the tests of the packages that the change can affect, by the rules in
`vitest.affected.ts` (DECISIONS.md, "A pull request runs the tests it can
affect").

## Conventional choices made without a dedicated discussion

Per the brief's instruction to pick the conventional option and note it
here:

- **ESM throughout** (`"type": "module"`), `NodeNext` module resolution,
  explicit `.js` extensions on relative imports (required by `NodeNext`
  even though the source files are `.ts`).
- **`noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`** enabled
  in `tsconfig.base.json` — stricter than default `strict: true`, costs a
  little extra care at optional-field boundaries (see the
  `resolveRevisions` wrapper for the pattern: spread a key in only when
  the optional value is defined, never assign `undefined` to it
  directly) but catches real bugs in a tool whose entire value
  proposition is correctness.

## Everything else

Anything not covered above and not yet decided is an open design
question — see `docs/ROADMAP.md`'s "Open design questions" and
`docs/DECISIONS.md`, the index of the decision records.
