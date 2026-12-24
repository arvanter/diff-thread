# Mechanical and test buckets

- **Status:** Accepted
- **Date:** 2026-12-13 (DT-006).
- Partly superseded by [0056 Partial-file mechanical entries carry their hunks](0056-partial-file-mechanical-entries-carry-their-hunks.md): formatting-only, not-in-project and outside-declarations entries list the lines they cover
- Partly superseded by [0096 No changed test](0096-no-changed-test.md): what a changed test is attached to through a namespace, a file under one name, `export =`, `module.exports =` or a default export

## Context and Problem Statement

**Why:** bucketing before the graph keeps tests, config and generated
code out of the stories and out of the caller search, and hands the
graph, entry points and stories the one list they must agree on. Routing
by owner follows the mapper's attribution, so no line changes owner
between stages.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `bucketMechanical` runs straight after `mapHunksToSymbols`,
before the graph (user decision 1A). It sorts every changed file and every
changed line into exactly one place: `storyChanges` (what the graph,
entry points and stories get), `mechanicalChanges` or `testChanges`.

- **Routing by owner.** A symbol's change (a story or formatting-only
  change) goes with its symbol's file; a line no symbol owns goes with its
  own file; a file with no hunks goes with its own path (head-side,
  base-side if deleted). So a linked template's lines go with the class
  that links it, as the mapper attributes them.
- **Whole-file rules, in precedence order** (user decision 4A), matched on
  the routing path with exact case, on the file name or on whole folder
  names, never across a `/`. Rule 1 comes from the diff; rules 2 to 5 are
  lists of names and patterns in `pipeline/file-rules.ts`:
  1. `rename-or-move`: a pure rename (renamed, not binary, no hunks)
     (user decision 5). A renamed binary whose content changed is not a
     pure rename. Every entry for a renamed file, whatever its reason,
     carries `oldFilePath`, so a move with only mechanical edits still
     shows where the file came from;
  2. `lockfile`: `package-lock.json`, `npm-shrinkwrap.json`,
     `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`, `bun.lockb`, `deno.lock`;
  3. `generated`: `.generated.` or `.gen.` in the name, `.min.js`,
     `.min.css`, `.map`, `_pb.ts`, `_pb.js`, `.pb.ts`, anything under a
     `generated` or `__generated__` folder; and, as labels only (not C#
     support), `.g.cs`, `.g.i.cs`, `.Designer.cs`, a name ending
     `ModelSnapshot.cs`, and `Reference.cs` under `Service References` or
     `Connected Services`. Never read from `.gitattributes` or any other
     git-only marker (VCS boundary);
  4. `config`: `package.json`, `tsconfig*.json`, `jsconfig*.json`,
     `<tool>.config.{js,cjs,mjs,ts,cts,mts,json}` (also
     `<tool>.<variant>.config.*`) where `<tool>` is on an allow-list of
     build, lint, format and test tools in `file-rules.ts`, `.<name>rc`
     bare or with
     `.json`, `.js`, `.cjs`, `.mjs`, `.yaml` or `.yml`, `.editorconfig`,
     `angular.json`, `nx.json`, `pnpm-workspace.yaml`. Git-named files
     (`.gitignore`, `.gitattributes`) are not config: they fall through
     to `not-in-project`. Any `*.config.*` name was rejected: app code
     uses it too (Angular's `app.config.ts`, NestJS's `database.config.ts`),
     and hiding a real change is worse than showing a tool config as a
     story. A tool missing from the list is shown as code; supporting
     another ecosystem means adding its tool names to the list;
  5. test file: a script file named `*.test.*`, `*.spec.*`,
     `*.<name>-spec.*` (e.g. `.e2e-spec.ts`), `*_test.*` or `*.cy.*`,
     anything under a `__tests__`, `__snapshots__` or `__mocks__` folder,
     a `.snap` file. Plain `test/`, `tests/` or `e2e/` folders are not
     enough on their own, since they can hold shared helpers: such a file
     not named as a test is treated as code (a known limit).
- **Everything else.** A file a rule claims takes all of its changes.
  Otherwise a formatting-only symbol gives its file `formatting-only`, a
  line no symbol owns gives its file the mapper's reason (`not-in-project`
  or `outside-declarations`, the same names as `UnattributedReason`), and
  every other change stays in `storyChanges`, in the mapper's order.
- **Files with no hunks.** A binary is `not-in-project`; a program
  script file on the side it exists (an empty added file, a mode change)
  is `outside-declarations`; anything else is `not-in-project`.
- **Conservation.** The stage checks its own partition: each `+` and `-`
  line of every hunk, keyed by the hunk's own file, side and line, is
  placed exactly once, and each file with no hunks, keyed by its position
  in the diff, exactly once; a breach throws as a pipeline bug. With
  `orderStories` showing each story change exactly once, every hunk is in
  exactly one place, and `unclassifiedChanges` stays empty.
- **Test attachment** (user decision 3A). A changed test file is read on
  head (base when deleted), whether or not the tsconfig includes it:
  parsed on its own when outside the program, never added to it. Its
  `import` declarations and `import x = require()` are resolved with the
  loader's own module resolution, from the test's path, without recording
  gaps or changing `resolvedImport`; the checker then names each imported
  export's declaration, through re-exports. Type-only imports count; a
  namespace import counts every export; `import x = require()` counts
  `export =` or every export. A test is attached to each story change that
  is an imported symbol or nested under one (`Class.member`,
  `Class.<template>`, `Namespace.x`); with none, it is one
  `attached: false` entry. Formatting-only, mechanical and test-file
  symbols are never attached. `require()` calls, `import()`, mocks and
  test helpers are not followed. An import of a changed test that does
  not resolve (e.g. an alias only a test tsconfig defines) adds one line
  to `metadata.warnings`, so an `attached: false` that may be wrong is
  never silent.
- **Order.** `mechanicalChanges` by repo id, file path, reason and old
  path; `testChanges` by repo id, file path and exercised symbol key; both
  by code point, with duplicates removed.

### Consequences

**Known limits:** a generated or config file's symbols are seen by the
graph as unchanged code, so a changed generated type does not set
`hasChangedTypes`, and such a symbol can appear as context with changed
text. A file that an earlier rule claims (e.g. `__tests__/x.generated.ts`)
is not a test file for the graph either. Routing by owner means a
template or style file linked by a class in a test or generated file
appears only under its owner's
entry, and a linked file under `generated/` that belongs to a production
component is in its story; "every hunk in exactly one place" is read as
"every hunk is placed; a linked resource file is represented by its
owner's entry".
