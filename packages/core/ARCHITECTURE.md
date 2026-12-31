# Architecture of `@diffthread/core`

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
        |                           changedTests: { imported, unresolved } }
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

Each arrow is a pipeline stage in `packages/core/src/pipeline/`, one file
per stage, matching the brief's six stages (`resolve-revisions` covers
stage 1, `parse-diff` is the stage 1b split described below, and
`bucket-mechanical` is stage 6, run before the graph so that the graph,
`findEntryPoints`, `orderStories` and `findFacts` all get its
`storyChanges`; `find-facts` and `collect-code` came later, for the web
UI). `packages/core/src/analyze.ts` is the only file that calls them, in
order: `analyze()` gives the Walkthrough, and `buildReviewPackage()` runs
the same stages and then `collect-code`. Nothing else in `core` or `cli`
calls an individual stage directly.

## The stages

### `parse-diff`

`parse-diff` shares one internal file, not exported from the pipeline
barrel, with `map-hunks-to-symbols`, `bucket-mechanical` and
`collect-code`: `file-diffs` (the path a changed file goes by, the order of
changed files, and one key per changed line).

`parseDiff`
splits it per file, reads the extended headers itself (new/deleted file
mode, rename from/to, binary, quoted paths) and uses the `diff` npm
package (`parsePatch`) only for hunk bodies, returning `FileDiff[]`. jsdiff
alone drops those headers, so pure renames and binaries would vanish (see
`docs/DECISIONS.md`, "Diff text contract: git-style extended unified diff;
core parses headers").

### `load-projects`

`load-projects` loads the base and head ts-morph Projects from the same
tsconfig. Three internal files support it and are not exported from the
pipeline barrel: `checkout-resolution` (the resolution host: worktree
first, then the user's checkout for bare package imports, never outside
the checkout root), `load-in-chunks` (parses the program's files in
chunks, yielding and checking the abort signal between them) and
`unresolved-imports` (turns the imports that stayed unresolved into
`metadata.warnings`, or into the "dependencies are not installed" error).
`LoadedSide.resolveModule` resolves an import from any file of a
checkout, in the program or not, with the same resolution, recording no
gap and leaving `resolvedImport` unchanged; `bucket-mechanical` uses it
for test files. It shares the loader's lookup caches on purpose, so they
fill earlier when the change has test files; that changes no answer.
Shared with `map-hunks-to-symbols` (through `angular-resource-links` and
`resource-changes`): `sideWarnings` from `unresolved-imports` (labels each
warning with the sides it appears on; `build-change-graph` uses it too, for
its template warnings) and, from `util/`, `findWithExactCase` (a repo-relative path as
stored, each segment matching its case exactly, given a directory-listing
function) and `errorCode`.
See DECISIONS.md, "Project loading".

### `map-hunks-to-symbols`

`map-hunks-to-symbols` reads only the parsed source files of the program
(`LoadedSide.projectFiles`), never the type checker. Nine internal files
support it and are not exported from the pipeline barrel: `symbol-index`
(the symbols a file declares, with their names, kinds and spans, and a
symbol's first declaration), `parsed-side` (one file on one side: its
symbols by name, with their tokens cached), `lineless-symbols` (the symbols
that changed without a changed line of their own, and the line each is
declared at),
`line-span` (a line's text extent and which symbol spans hold it, shared
by the index and line ownership, and a position's line counted as git
counts it, in a source file or in plain text, used by `lineless-symbols`
and by `build-change-graph`'s `symbol-walk`, `graph-positions`,
`template-edges` and `symbol-ranges` helpers), `hunk-slices` (the owner of each changed
line, and slicing a hunk per owner, with changed blank lines kept with the
code they touch), `signature-text` (a symbol's printed declaration without its body),
`own-tokens` (a symbol's own tokens and the symbols nested in it, for
formatting-only detection and for `lineless-symbols`),
`unattributed-reason` (the reasons a line has no symbol; the barrel
re-exports the constant through the stage) and `owner-keys` (the slice
owner keys `hunk-slices` groups by).
Three more attribute template and style files: `angular-resource-links`
(Angular-specific: the files each component links through `@Component`,
where each link is written, the references it can't link, and a
component's inline `template:`),
`resource-owners` (one side's owner of each linked file, with each linking
class's decorator-string offsets) and
`resource-changes` (slices and classifies the hunks of linked files). Links
are read on every run. `angular-resource-links` shares two files with
`bucket-mechanical`: `stored-files` (a path as it is stored on one side, the
same on every file system; `edge-targets`' `TargetSide` holds it) and
`value-in` (an expression without the parentheses and types around it). Besides the changes, the stage returns
`resourceOwners` (the classes that use each changed template or style
symbol), `linkedResources` (every linked file of each side with its symbol,
its classes under that side's paths and, for each class, the offsets of the
decorator strings that name the file, for `buildChangeGraph`) and
`warnings`, which `analyze()` merges into `metadata.warnings`.
`next-turn` (yield to the event loop) is shared with `load-in-chunks`:
the loader yields between chunks of files, the mapper between files and
`angular-resource-links` between chunks of files, and each checks the
abort signal every time. See
DECISIONS.md, "Symbol mapping", "Signatures are printed declaration
syntax", "Formatting-only is decided per symbol on its own tokens",
"Angular templates and styles: linked resources" and "Symbols with no
changed line of their own".

### `bucket-mechanical`

`bucket-mechanical` sorts the changes into the stories and the mechanical
and test buckets; see DECISIONS.md, "Mechanical and test buckets". Six
internal files are private to it, not exported from the pipeline barrel:
`test-imports` (the repo symbols a test file imports by name, for
`testChanges`, and all that it reaches, for the fact `no-changed-test`),
`import-requests` (the imports and loads written in a file), `passed-on`
(what a file exports from other files), `imported-code` (the code behind an
import, through the loader's `resolveModule` and the checker),
`exported-code` (what an exported name stands for, and what its value holds)
and `without-code` (whether an import that finds nothing can't hold reviewed
code). It shares
`is-under` (whether a symbol is written inside another) with `find-facts`;
`file-rules` (the lockfile, generated, config and test-file name rules, and
`isScriptFile`, which the mapper's files also use) with
`build-change-graph`, whose `edge-targets` treats a test file as external
(DECISIONS.md, "Test files are outside the graph"); and `head-paths` (a
renamed file's head path, and its base path from that) with
`build-change-graph`, `resource-changes` and `collect-code`. It names a
test's imports with `edge-targets` (`TargetSide`, `isAlias` and
`moduleSpecifierOf`) and `symbol-index` (the path of a namespace), writes out
a load whose path is worked out while running with `edge-hints`, and counts
changed lines through `file-diffs`, with `changedLineNumbers`, which sits beside
`DiffHunk` in `types/diff.ts` and is exported from core so the CLI and its
end-to-end test number lines the same way.

### `build-change-graph`

`build-change-graph` walks each changed symbol's declaration through the
type checker and returns its outgoing edges, the unchanged context around
the changes (callers and callees, with their frontier), and each change's
parameter and return annotations, and, for the run only, where each changed
symbol is declared, where each resolved edge's call sits and every direct
caller of each changed symbol, those past the caller cap too
(`declarations`, `callSites`, `directCallers`), and every place in
TypeScript code and in
Angular templates where each edge is made (`edgeUses`, which goes into the
Walkthrough, one entry per edge), and the lines each changed and context
symbol is on (`symbolRanges`, which goes there too). Fourteen internal
files support it and are
not exported from the pipeline barrel: `template-edges` (template symbols
as graph nodes: their bindings, links and callers, every place each
template edge is made, and the warnings of changed templates; it knows no
framework, and `build-change-graph` hands it Angular's rules),
`angular-template-bindings` (Angular-specific: parses a template with the
bundled `@angular/compiler` into the members it calls, reads and writes,
with every place each is named and whether that place could be confirmed,
and the pipes and elements it uses), `literal-offsets` (maps an offset in
an inline template's string literal back to the class file, up to the
literal's first backslash), `symbol-walk` (one symbol's outgoing
edges and every place it makes each, cached per side and symbol for the run, and the located symbol and
template types the walk, the search and the templates share), `reference-search` (a
symbol's callers: the language service's reference search proposes
candidates, and so does a search for the classes that inherit a
constructor, through `extends` clauses and the variables and default
exports that hold a class; each candidate's own walk decides),
`inherited-constructor` (the constructor a class without one runs:
follows each `extends` expression by its type, up the chain, for the walk
and for `super(...)`; it also tells the subclass search which class an
`extends` clause belongs to and whether it has a constructor), `context-expansion`
(the level-by-level expansion, its caps, frontier and the signature-change
flag), `edge-targets` (classifies what a call, type or reference targets,
in a fixed order, names a target's symbol and remembers where each side
found it),
`edge-hints` (the `toHint` text of an unresolved edge), `graph-positions`
(turns the walks' positions into `declarations`, `callSites` and
`edgeUses`, template uses included, gives `context-expansion` a symbol's
line, and holds the order of two declarations, which the stages after this
one share), `injection-token`
(the dependency-injection checks: a constructor parameter decorated with
`@Inject(token)`, a property initialised with `inject(token)`),
`react-state-setter` (whether a local variable is the setter of React's own
`useState`, for `edge-targets`, which hands it the look-ups it needs),
`symbol-ranges` (the runs of lines a symbol's code is on, on both sides:
its spans in `symbol-index`, or every line of the files a template or
styles symbol stands for; it joins runs that touch in one pass, relying on
`symbol-index` giving a symbol's spans in file order) and
`type-info` (a change's annotations; the barrel re-exports `ChangeTypeInfo`
through the stage). It shares `angular-resource-links` (a component's
inline template, as text and as the literal it was read from) and `resource-owners` (the linked-file types, their `path#name` key and
whether a linked file is the same symbol on both sides) with
`map-hunks-to-symbols`, and `value-in` with it and `bucket-mechanical`; it shares `symbol-index` (to name a target's symbol and find a change's declarations, and `Span` and `compareSpans`, which `angular-template-bindings` and `template-edges` use for places too)
and `signature-text` (its printer, for type annotations) with
`map-hunks-to-symbols`, `line-span` (a node's start and end line and column, an offset's in a template's text, or a text's last line, counted as git counts lines) with
the index and line ownership, and `next-turn`
with the loader and mapper: it
yields between chunks of changes and between the searches and walks of the
expansion, and checks the abort signal each time. See
DECISIONS.md, "Change graph edges: what is repo code, and how a target is
classified", "Step type info: annotations as written", "Context expansion:
how the graph grows around a change", "Affected by a signature change",
"Bundled Angular compiler", "Angular template edges", "Uses: where each
link and gap sits", "Uses in Angular templates", "Symbol ranges: the
lines each symbol is on" and "React's state setters are external". It reads
`LoadedSide.resolvedImport`, the loader's own record of the file each
import resolved to, so an import the checker gives no symbol is told apart
from one that resolved to no file. `util/` holds `slashed` (backslashes to
forward slashes), which the loader and this stage both use.

### find-entry-points and order-stories

`find-entry-points` and `order-stories` share one internal file, not
exported from the pipeline barrel: `story-links` (the links between changed
symbols, directly or through unchanged code, with each link's `via`, the
symbol order and the children order), built once per stage call from
`changes` and the `ChangeGraph`, so both stages agree on what reaches what.
`findEntryPoints` takes the strongly connected components of those links
and gives one entry point per component no other component reaches.
`orderStories` walks from each entry point, and first from each symbol
shared by three or more stories, depth first in children order. Both use
`line-span`'s position order, and `graph-positions`' key for a
`(from, to)` pair and order of two declarations (the symbol order, which
`find-facts` uses too), and `orderStories` sorts each step's edges with
`symbol-walk`'s edge order, the one `ChangeGraph.edges` is sorted by. See DECISIONS.md, "Story ordering: cycles",
"Story ordering: entry points, steps and via" and "Shared-symbol ownership".

### `find-facts`

`find-facts` works out what a reviewer can check about the changed symbols
(`Walkthrough.facts`): callers that were not updated, circular
dependencies, gaps, wide use and code that no changed test imports. It is
the last stage that makes the Walkthrough, and searches no code: it reads
the changes, the graph with its run-only `directCallers`, the stories, the
mechanical changes and what the changed tests import. One internal file is private to it, not
exported from the pipeline barrel: `circles` (which links close a circle,
and the shortest way round, given the links as pairs of keys, the changed
symbols in the order the stories show them and the order that breaks ties).
It shares `full-steps` (the symbols that steps show in full, in order), also
outside the barrel, with `order-stories`: each checks that no change is
missing from the stories. An unchanged symbol counts as declared at
`line-span`'s start of a line.
See DECISIONS.md, "Review facts: what each one means" and "No changed test".

### `collect-code`

`collect-code` runs only for a review package, and is the one stage that
reads the finished Walkthrough. From the two checkout folders it reads the
text of every file `symbolRanges` points at, on each side, and it gathers
the diff of every changed file whose changed lines are not all in a story
step or a mechanical entry, and of one without changed lines that no entry
with hunks stands for, such as a pure rename. It leaves out what is binary,
too large or not UTF-8, says why, and checks the abort signal before each
file and at the end. See
DECISIONS.md, "Review package: the Walkthrough with its code".

## Data model

Key design points (see inline doc comments on each type for full detail):

- **`SymbolId` carries a `repoId`, always** — even though M1 only ever
  produces one `RepoRef` — so that merging Walkthroughs from multiple
  repos later (see Roadmap) never requires reshaping this type.
- **`Edge` is a discriminated union on `resolved`** — a resolved edge has
  a `to: SymbolId`; an unresolved one has `toHint` + `reason` instead.
  This makes "did we actually resolve this" a type-level question, not a
  nullable-field convention that's easy to forget to check.
- **Where an edge is made is a table, not a field on `Edge`** —
  `Walkthrough.edgeUses` has one entry per edge, with its uses in
  TypeScript code and in Angular templates (none for a shared template or
  styles file's link back to a class), because several stages merge edges
  by key and positions on `Edge` would overwrite each other. See
  DECISIONS.md, "Uses: where each link and gap sits" and "Uses in Angular
  templates".
- **Facts are a table too, not fields on `Step`** — `Walkthrough.facts`
  is one sorted list of a union on `kind`, because a symbol can have two
  steps and a circular dependency belongs to a link. See DECISIONS.md,
  "Review facts: what each one means".
- **So are the lines each symbol is on** — `Walkthrough.symbolRanges` has
  one entry per changed and context symbol, each with every run of lines on
  both sides, because overloads and accessors are written in several places
  and a template's file is not its class's. See DECISIONS.md, "Symbol
  ranges: the lines each symbol is on".
- **File text is beside the Walkthrough, never in it** — `ReviewPackage`
  holds the Walkthrough, the text of the files its symbols are in and the
  diffs of the files set aside, so `analyze --json` holds no more code than
  its hunks. A file it can't show is listed with a `LeftOutReason`. See DECISIONS.md,
  "Review package: the Walkthrough with its code".
- **A symbol shared across stories renders once** — `Story.steps` is
  `StoryStep[]`, a union of `{ type: 'full', step }` and
  `{ type: 'shared-ref', symbol, renderedInStoryIndex }`, each with its
  `depth` in the story and the unchanged symbols it is reached `via`. See
  DECISIONS.md, "Shared-symbol ownership", for which story shows it in
  full.

## Testing

Fixture repos (`fixtures/*`, documented in `fixtures/README.md`) are
plain `base/`/`head/` source pairs with no committed git history.
`packages/core/test/helpers/build-fixture-repo.ts` builds a throwaway git
repo from one at test time (`git init`, commit `base/`, commit `head/`),
so pipeline tests exercise the real `resolveRevisions` worktree logic
rather than a mock. Its commit identity and dates are fixed, so a fixture
always gets the same commit hashes.
