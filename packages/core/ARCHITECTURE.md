# Architecture of `@diffthread/core`

How the analysis works inside, and why: the stages in the order in which they run, the
helpers they share, the data model and the tests. How this package works together with
the others is in [the overview](../../docs/ARCHITECTURE.md).

## Where things are

- **Module layout**: one file per pipeline stage, one file per data-model
  concept, barrel `index.ts` per directory. No "god file." Pure,
  dependency-free helpers shared by several stages (no ts-morph, no core
  types) live one per file in `packages/core/src/util/`, which is not
  re-exported from the package root.

## How a run goes

```
repoRoot, baseRef, headRef? (adapter default: HEAD), VcsAdapter (from cli)
        |
        v
  [adapter] resolveRevisions ---> { baseCommit (merge-base), headCommit,
        |                           headRef, basePath, headPath, remote? }
        v
  [adapter] getUnifiedDiff -----> git-style extended unified-diff text
        |
        v
  [core]   parseDiff -----------> FileDiff[]              <-- VCS-agnostic from here down
        |
        v
  [core]   chooseProject -------> { projects, totalFiles }
        |                         (only without a given project; several: pickProject answers)
        v
  [core]   loadProjects --------> LoadedProjects { project, base, head, warnings }
        |                         (one tsconfig, both worktrees, packages from the checkout)
        v
  [core]   mapHunksToSymbols ----> { changes, formattingOnly: SymbolChange[],
        |                           unattributedHunks (each with a reason),
        |                           resourceOwners, linkedResources, warnings }
        |
        v
  [core]   bucketMechanical -----> { storyChanges: SymbolChange[],
        |                           mechanicalChanges, testChanges,
        |                           changedTests: { imported, unresolved },
        |                           warnings }
        |                         (changedTests: run-only, for findFacts; `unresolved` also
        |                          goes into the Walkthrough)
        |
        v
  [core]   buildChangeGraph -----> ChangeGraph { edges, context, typeInfo, warnings,
        |                           declarations, callSites, directCallers, edgeUses,
        |                           symbolRanges }
        |                         (context: ContextGraph { symbols, edges, frontier };
        |                          declarations, callSites: run-only positions;
        |                          directCallers: run-only, past the caller cap too;
        |                          edgeUses: where each edge is made, into the Walkthrough;
        |                          symbolRanges: the lines each symbol is on, also into it)
        |
        v
  [core]   findEntryPoints ------> SymbolId[]
        |
        v
  [core]   orderStories ---------> Story[]
        |
        v
  [core]   findFacts ------------> Fact[]
        |
        v
  assembled into a single Walkthrough (analyze() in packages/core/src/analyze.ts)
        |
        v  only in buildReviewPackage(), before the checkouts are removed
  [core]   collectCode ----------> { sources: FileCode[], setAside: SetAsideFile[] }
        |
        v
  ReviewPackage { walkthrough, sources, setAside }
```

Each arrow is a pipeline stage in `packages/core/src/pipeline/`, one file per stage.
`packages/core/src/analyze.ts` is the only file that calls them, in order: `analyze()`
gives the Walkthrough, and `buildReviewPackage()` runs the same stages and then
`collect-code`. Nothing else in `core` or `cli` calls an individual stage directly.

`resolve-revisions` is the one stage that gets the adapter. `analyze.ts` itself asks the
adapter for the text of the diff. `bucket-mechanical` runs before the graph, so that the
graph, `findEntryPoints`, `orderStories` and `findFacts` all get its `storyChanges`.

## The stages

### `parse-diff`

`parseDiff` splits the text of the diff per file, reads the extended headers itself
(new/deleted file mode, rename from/to, binary, quoted paths) and uses the `diff` npm
package (`parsePatch`) only for hunk bodies, returning `FileDiff[]`. jsdiff alone drops
those headers, so pure renames and binaries would vanish. See DECISIONS.md, "Diff text
contract: git-style extended unified diff; core parses headers".

### `choose-project`

`choose-project` finds the tsconfig to load from the changed files, when `analyze()` is
given none. It reads configs and imports only, and makes no program.

- **`project-members` says which files a config holds,** for one side. It lists them as
  the loader does (`read-config`), and follows imports with the loader's own walk
  (`load-in-chunks`, `checkout-resolution`), so that both see the same files.
- **It reads leniently.** What is wrong in a config is left to `load-projects`, which
  explains it.
- **`analyze()` asks, not this stage.** With several projects it calls `pickProject`, or
  rejects when there is none. It reports the choice through `onProject` before the code
  is loaded.

See DECISIONS.md, "The project is chosen from the changed files".

### `load-projects`

`load-projects` loads the base and head ts-morph Projects from the same tsconfig.
`checkout-resolution` says where an import is looked for, and `unresolved-imports` what
becomes of one that is not found: a warning, or the "dependencies are not installed"
error.

`LoadedSide.resolveModule` resolves an import from any file of a checkout, in the
program or not, with the same resolution, recording no gap and leaving `resolvedImport`
unchanged. `bucket-mechanical` uses it for test files. It shares the loader's lookup
caches on purpose, so they fill earlier when the change has test files; that changes no
answer.

See DECISIONS.md, "Project loading: chunked, with the program as the authority",
"Package resolution: worktree first, inside the checkout root, mode per import" and
"Missing packages: when analysis stops, when it warns".

### `map-hunks-to-symbols`

`map-hunks-to-symbols` reads only the parsed source files of the program
(`LoadedSide.projectFiles`), never the type checker.

- **Lines are counted as git counts them** (`line-span`), and the graph's positions go
  through the same file, so that both mean the same line.
- **`angular-resource-links` is the only helper of this stage that knows Angular.** It
  reads which template and style files each component links, on every run.
- **Besides the changes it returns** `resourceOwners` (the classes that use each changed
  template or style symbol), `linkedResources` (every linked file of each side with its
  symbol, its classes under that side's paths and, for each class, the offsets of the
  decorator strings that name the file, for `buildChangeGraph`) and `warnings`, which
  `analyze()` merges into `metadata.warnings`.
- **It yields** to the event loop between files, and `angular-resource-links` between
  chunks of files, and each checks the abort signal every time.

See DECISIONS.md, "Symbol mapping: what is a symbol, and the naming rule", "Signatures
are printed declaration syntax", "Formatting-only is decided per symbol on its own
tokens", "Blank lines go with the code they touch", "Angular templates and styles:
linked resources" and "Symbols with no changed line of their own".

### `bucket-mechanical`

`bucket-mechanical` sorts the changes into the stories and the mechanical and test
buckets.

- **What a test imports is found through the loader's `resolveModule`,** because a test
  file is often not in the program. `imported-code` then finds the code behind the
  import, with the checker.
- **`test-imports` gives two answers:** the repo symbols a test file imports by name,
  for `testChanges`, and all that it reaches, for the fact `no-changed-test`.
- **One rule says what a test file is** (`file-rules`), here and in the graph, where
  `edge-targets` treats one as external.
- **Changed lines are counted with `changedLineNumbers`,** beside `DiffHunk` in
  `types/diff.ts`. Core exports it, so that the CLI and its end-to-end test number lines
  the same way.

See DECISIONS.md, "Mechanical and test buckets", "Test files are outside the graph" and
"No changed test".

### `build-change-graph`

`build-change-graph` walks each changed symbol's declaration through the type checker.
The picture above names what it returns. `declarations`, `callSites` and `directCallers`
are for the run only, and `directCallers` also has the callers past the caller cap.

- **`symbol-walk` makes all edges of TypeScript code,** once for each side and symbol.
  The search for callers only proposes candidates, and each candidate's own walk decides
  (`reference-search`). So a symbol's callers and its edges never come from two rules.
- **`edge-targets` alone says what a call, type or reference targets,** in a fixed
  order.
- **`template-edges` makes the edges of templates, and knows no framework.**
  `build-change-graph` hands it Angular's rules, which are in
  `angular-template-bindings`.
- **An import the checker gives no symbol** is told apart from one that resolved to no
  file by `LoadedSide.resolvedImport`, the loader's own record.
- **`symbol-ranges` joins runs of lines in one pass,** so it relies on `symbol-index`
  giving a symbol's spans in file order.
- **`graph-positions` holds the order of two declarations,** which the stages after this
  one share.
- **It yields** between chunks of changes and between the searches and walks of the
  expansion, and checks the abort signal each time.

See DECISIONS.md, "Change graph edges: what is repo code, and how a target is
classified", "Caller search: the reference search proposes, the walk decides",
"Inherited constructors: the class links to the constructor it runs", "Step type info:
annotations as written", "Context expansion: how the graph grows around a change",
"Affected by a signature change", "Bundled Angular compiler: 21.2.27, exact pin",
"Angular template edges", "Uses: where each link and gap sits", "Uses in Angular
templates", "Symbol ranges: the lines each symbol is on" and "React's state setters are
external".

### find-entry-points and order-stories

Both stages get the links between changed symbols, directly or through unchanged code,
from `story-links`. Each builds them from `changes` and the `ChangeGraph`, so both agree
on what reaches what.

`story-links` puts the links of a symbol in reading order: by where each one is made
(`callSites`, compared with `line-span`), and then by the order of two declarations. The
orders come from the graph too: that of two declarations from `graph-positions`, and
that of a step's edges from `symbol-walk`, by which `ChangeGraph.edges` is sorted.

See DECISIONS.md, "Story ordering: cycles", "Story ordering: entry points, steps and
via" and "Shared-symbol ownership".

### `find-facts`

`find-facts` works out what a reviewer can check about the changed symbols
(`Walkthrough.facts`). It is the last stage that makes the Walkthrough, and searches no
code: it reads the changes, the graph with its run-only `directCallers`, the stories,
the mechanical changes and what the changed tests import.

Like `order-stories` it checks that no change is missing from the stories, through
`full-steps`. See DECISIONS.md, "Review facts: what each one means" and "No changed
test".

### `collect-code`

`collect-code` runs only for a review package, and is the one stage that reads the
finished Walkthrough. It reads files from the two checkout folders, so it runs before
those are removed, and checks the abort signal before each file and at the end. See
DECISIONS.md, "Review package: the Walkthrough with its code".

## Which helpers several stages share

These files stand in `pipeline/` and outside its barrel. They can't go in `util/`,
because they use ts-morph or core's types, or aren't pure. A stage counts here also when
its own work needs the file only through another helper.

| Helper                   | Stages                                                                                                                | What they share                                                                                                 |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `file-diffs`             | `parse-diff`, `map-hunks-to-symbols`, `bucket-mechanical`, `collect-code`                                             | The path a changed file goes by, the order of changed files, and one key per changed line                       |
| `file-rules`             | `choose-project`, `map-hunks-to-symbols`, `bucket-mechanical`, `build-change-graph`                                   | The name rules for lockfiles, generated, config and test files and projects of tests, and what a script file is |
| `head-paths`             | `map-hunks-to-symbols`, `bucket-mechanical`, `build-change-graph`, `collect-code`                                     | A renamed file's head path, and its base path from that                                                         |
| `unresolved-imports`     | `load-projects`, `map-hunks-to-symbols`, `build-change-graph`                                                         | `sideWarnings`: each warning with the sides it appears on                                                       |
| `read-config`            | `choose-project`, `load-projects`                                                                                     | A tsconfig as TypeScript reads it                                                                               |
| `load-in-chunks`         | `choose-project`, `load-projects`                                                                                     | The walk along imports                                                                                          |
| `checkout-resolution`    | `choose-project`, `load-projects`                                                                                     | Where an import is looked for                                                                                   |
| `next-turn`              | `choose-project`, `load-projects`, `map-hunks-to-symbols`, `build-change-graph`                                       | Yield to the event loop                                                                                         |
| `line-span`              | `map-hunks-to-symbols`, `bucket-mechanical`, `build-change-graph`, `find-entry-points`, `order-stories`, `find-facts` | Lines and positions, counted as git counts them                                                                 |
| `symbol-index`           | `map-hunks-to-symbols`, `bucket-mechanical`, `build-change-graph`                                                     | The symbols a file declares, with their names, kinds and spans                                                  |
| `signature-text`         | `map-hunks-to-symbols`, `build-change-graph`                                                                          | A declaration, printed                                                                                          |
| `angular-resource-links` | `map-hunks-to-symbols`, `build-change-graph`                                                                          | The files each component links, and a component's inline template                                               |
| `resource-owners`        | `map-hunks-to-symbols`, `build-change-graph`                                                                          | Which symbol a linked file is, on one side and on both                                                          |
| `stored-files`           | `map-hunks-to-symbols`, `bucket-mechanical`, `build-change-graph`                                                     | A path as it is stored on one side, the same on every file system                                               |
| `value-in`               | `map-hunks-to-symbols`, `bucket-mechanical`, `build-change-graph`                                                     | An expression without the parentheses and types around it                                                       |
| `edge-targets`           | `bucket-mechanical`, `build-change-graph`                                                                             | `TargetSide`, and what a name stands for                                                                        |
| `edge-hints`             | `bucket-mechanical`, `build-change-graph`                                                                             | The text for a target that isn't known                                                                          |
| `graph-positions`        | `build-change-graph`, `find-entry-points`, `order-stories`, `find-facts`                                              | The order of two declarations, and a key for a `(from, to)` pair                                                |
| `symbol-walk`            | `build-change-graph`, `order-stories`                                                                                 | The order of edges                                                                                              |
| `is-under`               | `bucket-mechanical`, `find-facts`                                                                                     | Whether a symbol is written inside another                                                                      |
| `story-links`            | `find-entry-points`, `order-stories`                                                                                  | The links between changed symbols                                                                               |
| `full-steps`             | `order-stories`, `find-facts`                                                                                         | The symbols that steps show in full, in order                                                                   |

## Data model

Key design points (see inline doc comments on each type for full detail):

- **`SymbolId` carries a `repoId`, always** — even though a run only ever produces one
  `RepoRef` — so that merging Walkthroughs from multiple repos later (see Roadmap) never
  requires reshaping this type.
- **`Edge` is a discriminated union on `resolved`** — a resolved edge has a
  `to: SymbolId`; an unresolved one has `toHint` + `reason` instead. This makes "did we
  actually resolve this" a type-level question, not a nullable-field convention that's
  easy to forget to check.
- **Where an edge is made is a table, not a field on `Edge`** (`Walkthrough.edgeUses`),
  because several stages merge edges by key and positions on `Edge` would overwrite each
  other. See DECISIONS.md, "Uses: where each link and gap sits" and "Uses in Angular
  templates".
- **Facts are a table too, not fields on `Step`** (`Walkthrough.facts`), because a
  symbol can have two steps and a circular dependency belongs to a link. See
  DECISIONS.md, "Review facts: what each one means".
- **So are the lines each symbol is on** (`Walkthrough.symbolRanges`), because overloads
  and accessors are written in several places and a template's file is not its class's.
  See DECISIONS.md, "Symbol ranges: the lines each symbol is on".
- **File text is beside the Walkthrough, never in it** — in `ReviewPackage`, so
  `analyze --json` holds no more code than its hunks. See DECISIONS.md, "Review package:
  the Walkthrough with its code".
- **A symbol shared across stories renders once** — `Story.steps` is a union of full
  steps and references to the story that has the step. See DECISIONS.md, "Shared-symbol
  ownership", for which story shows it in full.

## Testing

Fixture repos (`fixtures/*`, documented in `fixtures/README.md`) are
plain `base/`/`head/` source pairs with no committed git history.
`packages/core/test/helpers/build-fixture-repo.ts` builds a throwaway git
repo from one at test time (`git init`, commit `base/`, commit `head/`),
so pipeline tests exercise the real `resolveRevisions` worktree logic
rather than a mock. Its commit identity and dates are fixed, so a fixture
always gets the same commit hashes. See DECISIONS.md, "Fixture format: real git repos,
built at test time" and "Fixture commits have fixed hashes".
