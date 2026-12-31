# Architecture

How the packages of DiffThread work together, and why. How each one works inside is in a
document of its own, listed under [Packages](#packages). How to use DiffThread is in
[the guide](USAGE.md).

## Principles

[The README](../README.md#principles) has the full list. The two that shape every design
choice below:

1. **Deterministic.** No LLM anywhere in the pipeline. Same input, same output, always.
2. **Honest about gaps.** A call that can't be resolved statically becomes an unresolved
   `Edge` with a reason — never a guess, never silently dropped.

## Packages

```
packages/
  vcs-git/   git adapter: what to compare, pull requests, checkouts, raw
             diff text. The only package that knows "git" exists. Depends on nothing in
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

| Package            | Name on npm           | How it works inside                                     |
| ------------------ | --------------------- | ------------------------------------------------------- |
| `packages/vcs-git` | `@diffthread/vcs-git` | [Its architecture](../packages/vcs-git/ARCHITECTURE.md) |
| `packages/core`    | `@diffthread/core`    | [Its architecture](../packages/core/ARCHITECTURE.md)    |
| `packages/cli`     | `diffthread`          | [Its architecture](../packages/cli/ARCHITECTURE.md)     |
| `packages/web`     | none, it is private   | [Its architecture](../packages/web/ARCHITECTURE.md)     |

### Why `vcs-git` is a separate package

The git/non-git seam is a **package boundary**, not just an internal convention someone
could accidentally blur. The dependency is inverted: `core` defines a `VcsAdapter` type
(`resolveRevisions`, `getUnifiedDiff`) and `analyze()` receives an implementation;
`vcs-git` matches that type structurally without importing `core`, and `cli` wires the
two together. A future `@diffthread/vcs-<other>` package implements the same type and
nothing in `core` changes.

### Why the CLI is thin

`packages/cli` is presentation only. It parses arguments with `commander` and renders
the `Walkthrough` that `core.analyze()` returns — as JSON or as readable terminal text.
It owns terminal-specific concerns (such as saying what a long analysis is doing)
because that's inherently a presentation concern, not an analysis one. It never touches
ts-morph, git, or the diff parser directly.

`diffthread view` makes the CLI host a local server too. That is still presentation:
core's `buildReviewPackage()` does the analysis, and the server hands the browser the
page and the package.

### How the page gets into the CLI, and the order of the build

The CLI depends on `@diffthread/web` as a dev dependency only, so `pnpm build` builds
the page first; the CLI's build then runs `tsc -b` and `scripts/copy-page.js`, which
replaces `dist/page/` with the page's `dist/`. The published `diffthread` package holds
`dist` only (its `files`), so the page ships inside it and nothing is fetched at run
time. See DECISIONS.md, "The page ships inside the CLI package".

`pnpm build` runs the build of each package, in the order in which they depend on each
other: `vcs-git` before `core` before `cli`. The CLI's own build makes sure of the first
two again, by the project references in its `tsconfig.json`.

## A run, from the command to the result

```text
diffthread analyze, diffthread view         cli
   |  asks what to compare: findRevisions() vcs-git
   |  hands over the adapter it gets
   v
analyze(), buildReviewPackage()             core
   |  asks the adapter for two temporary    vcs-git
   |  checkouts and the diff as text
   |  chooses the project, and asks the     cli
   |  command when there are several
   |
   +--> Walkthrough ----> printed as text or JSON         cli
   |
   +--> ReviewPackage --> the local server --> the page   cli, web
```

Each part is where its knowledge is: `vcs-git` knows what a branch or a pull request is,
core knows files and tsconfigs, and only the CLI talks to the reviewer. With `--base` and
without a word, the CLI skips the first step and hands over the plain adapter. See
DECISIONS.md, "What a word, a number or nothing opens" and "The project is chosen from
the changed files".

The two checkouts are removed before the command prints its result or serves the page.
The stages inside core are in [its
document](../packages/core/ARCHITECTURE.md#how-a-run-goes).

## What the packages hand each other

The types are in `packages/core/src/types/`, one file per concept, and
`docs/data-model.html` draws them.

- **`VcsAdapter`** goes from the CLI to core: two functions, one that makes the two
  checkouts and one that gives the diff as text.
- **`Walkthrough`** comes back from `analyze()`, and is what `--json` prints. It is a
  versioned public contract: any breaking change to a type it reaches raises
  `SCHEMA_VERSION` in `schema-version.ts`.
- **`ReviewPackage`** comes back from `buildReviewPackage()`: the Walkthrough, with the
  text of the files its code is in and the diff of each changed file that it doesn't hold
  in full. The page gets all it shows of the change from it.
- **The page asks the local server for three things:** the package, whether the
  reviewer's own copies of the files are still the same, and to open one of them in the
  editor.

### VCS boundary

The adapter contract is **git-style extended unified diff text** — a format, not a VCS
(`hg`, `svn` and `jj` emit it with `--git`).

A future non-git source only needs to produce the same text format. No `core/src` file
imports `@diffthread/vcs-git` — it's not even a runtime dependency — and nothing past
`parseDiff` knows git exists; `SymbolId.repoId` and `RepoRef` are the only VCS-adjacent
concepts visible below this line, and they're repo-identity concepts, not git concepts.

What the text has to hold is in DECISIONS.md, "Diff text contract: git-style extended
unified diff; core parses headers".

### Core types

Core has two entry points. The root one, `@diffthread/core`, holds
everything, so it loads ts-morph and Node modules. The second,
`@diffthread/core/types`, is `packages/core/src/types/`: types, constants
and pure helpers, with no import from outside that folder. The page imports
core through the second only. Lint reports any other import of core in
`packages/web/src`, and `core-types-bundle.test.ts` bundles the whole entry
point with Vite and fails when anything else comes with it. See
DECISIONS.md, "The page imports only core's types".

## How it is tested

Each package has its own tests, in its `test/` folder:

- **`packages/vcs-git`:** the adapter, on real git repositories.
- **`packages/core`:** each stage, many of them on the small changes in `fixtures/`,
  which become git repositories at test time.
- **`packages/web`:** what the page works out and shows, and the rules for its code.
- **`packages/cli`:** all of it together. Every fixture goes from git to the printed
  text, and the browser tests open the page of the installed package.

CI splits all Vitest files, of every package, into shards, which `vitest.shards.ts`
fills by how long each file takes (DECISIONS.md, "CI runs the tests in shards of equal
length"). On a pull request into `main` they hold only the tests of the packages that
the change can affect, by the rules in `vitest.affected.ts` (DECISIONS.md, "A pull
request runs the tests it can affect").

## Everything else

Why something is as it is: [the decisions](DECISIONS.md). What works and what comes
next: [the roadmap](ROADMAP.md).
