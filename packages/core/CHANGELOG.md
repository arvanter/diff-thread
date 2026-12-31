# @diffthread/core

## 0.3.0

### Minor Changes

- 5847569: Without `project`, `analyze()` and `buildReviewPackage()` now take the nearest tsconfig that holds the changed code instead of `tsconfig.json` at the top. When the change is in several projects they ask the new option `pickProject`, and without it they fail with a list of the projects. The new option `onProject` is told which project was taken, and `onStage` gets a new stage, `choose-project`.

## 0.2.0

### Minor Changes

- 3a3fd5c: Invert the VCS dependency and move the Walkthrough schema to 0.2.0.

  - `@diffthread/core` defines the `VcsAdapter` contract, and `analyze()` takes one (`vcs`) plus optional `headRef`, `repoId`, `signal` and `onDiagnostic`. Core no longer depends on `@diffthread/vcs-git`. Once the signal fires, any failure is reported as `AnalysisAbortedError`, and a failed cleanup becomes a diagnostic instead of hiding the result.
  - Schema 0.2.0 (breaking):
    - new `FileDiff`
    - `DiffHunk.header` removed in favour of `oldNoNewlineAtEnd`/`newNoNewlineAtEnd`
    - `RepoRef.root` removed
    - `metadata.baseCommit`/`headCommit` added
    - `metadata.startedAt`/`timings` removed, so the Walkthrough has no run-dependent data
  - `@diffthread/vcs-git`'s exported types match the new contract: merge-base, commits only, `basePath`, an optional `headRef` defaulting to `HEAD`, optional `AbortSignal`s, and `getUnifiedDiff(revisions, signal?)`.
  - CLI: adds `--repo-id`, sends diagnostics to stderr, prints error causes, and cleans up on SIGINT/SIGTERM (exit 130/143; a second signal exits immediately).

- b81a6a7: Implement `parseDiff`, which turns the adapter's git-style extended unified diff into a complete, deterministically ordered `FileDiff[]`.

  - Reads the extended headers itself (new/deleted file mode, rename from/to, binary, mode changes, C-quoted paths). jsdiff parses only the hunk bodies.
  - Pure renames, binaries, empty files and mode-only changes are kept, with zero hunks.
  - `\ No newline at end of file` markers become `oldNoNewlineAtEnd`/`newNoNewlineAtEnd`. Start lines keep unified-diff semantics, so an empty side starts at 0.
  - Files are sorted by path by code point, independent of input order. Hunks are sorted by position.
  - Input outside the adapter contract (copy headers, unknown headers, hunk counts that don't match) throws an exported `DiffParseError` carrying the file path and input line. Nothing is dropped silently.

  `@diffthread/vcs-git`: `getUnifiedDiff` rejects a diff in which a changed file's path is not valid UTF-8 with a `GitError`, instead of replacing the bytes with U+FFFD, which could merge two different paths into one. File contents are not checked.

- 7a21d81: Load the base and head TypeScript projects, with package imports resolved from your checkout.

  - New `loadProjects` stage: loads the same tsconfig in both revisions. `analyze()` takes a `project` option, repo-relative and defaulting to `tsconfig.json`. Clear errors when the tsconfig is missing on either side, references-only, matches no files or is invalid.
  - Package imports and tsconfig `extends`/`types` packages resolve from your checkout's `node_modules`. Relative imports and `paths` aliases stay inside the revision. Nothing resolves from outside the repository, and each import gets the ESM or CommonJS types that match its own file.
  - Loading runs in chunks, so an abort (Ctrl-C) stops it between chunks.
  - If a package import stays unresolved and no `node_modules` exists from the tsconfig's directory up to the repository root, analysis stops with "dependencies are not installed in your checkout". A `paths` alias or a `#` subpath import that fails never triggers this error. Otherwise, unresolved package imports appear in `metadata.warnings`, sorted and labelled with the side.
  - `Walkthrough.metadata.project` records the tsconfig analysed. It is a new required field, so the Walkthrough schema version goes to `0.3.0` (breaking).

  `diffthread`: new `--project <path>` option for `analyze`.

- 3196eeb: Map every TypeScript hunk to the symbol it changes, and move the Walkthrough schema to 0.4.0.

  - Schema 0.4.0 (breaking):
    - `SymbolChange` is a union on `change`: `added` carries `signatureAfter`, `removed` carries `signatureBefore`, `modified` carries `signature`, `signature-changed` carries both. `hunks` is never empty, and `oldFilePath` records a renamed file's base-side path.
    - `SymbolKind` gains `property` (class properties) and `module` (a file's loose top-level logic).

- 4848114: Attribute changed Angular template and style files to the component that links them through `@Component`, and move the Walkthrough schema to 0.5.0.

  - Schema 0.5.0 (breaking): `SymbolKind` gains `template` and `styles`. A component's linked template and style files are the symbols `Class.<template>` and `Class.<styles>` in the component's file; a template or style file linked by several components is its own symbol, `<template>` or `<styles>`, in that file.
  - A `templateUrl`, `styleUrl` or `styleUrls` entry that can't be linked (not a string literal, missing, outside the repository) is a warning in `metadata.warnings`, naming the component and the reason.
  - Locale files and other files nothing links stay unattributed hunks (`not-in-project`).
  - `SymbolKind`, `ChangeKind` and `FileDiffStatus` are also exported as constants listing their values; the JSON strings are unchanged.

- 014bca0: Link each changed symbol to the repo code it calls, references and uses as a type, and move the Walkthrough schema to 0.6.0.

  - Schema 0.6.0 (breaking for TypeScript code that builds edges): an unresolved edge's `reason` is one of a named set, `UnresolvedReason`: `interface-member`, `abstract-member`, `injection-token`, `callback-parameter`, `callback-property`, `local-variable`, `dynamic-property-access`, `any-typed`, `no-symbol`, `unresolved-import` and `dependency-import-unresolved`. The JSON strings are plain strings as before.
  - `EdgeKind` and `UnresolvedReason` are exported as constants listing their values.
  - Calls into installed packages and the TypeScript lib files give no edge. A call or type that can't be resolved, including one through an import that doesn't resolve or a package re-export of a package that isn't installed, gives an unresolved edge with its reason.
  - `buildChangeGraph` takes the parsed `files` and an optional `signal`, and also returns each change's parameter and return type annotations.

- b1c40f0: Load the unchanged code around a change, mark where loading stopped, and move the Walkthrough schema to 0.7.0.

  - Schema 0.7.0 (breaking): the Walkthrough gains `context` (`ContextGraph`): the unchanged symbols loaded around the changes (`ContextSymbol`, each with its hop distances, its line and `affectedBySignatureChange`), the edges between two of them, and the `frontier` (`FrontierEntry`, with `FrontierReason` `depth-limit`, `caller-cap` or `total-cap`, the line and, for a caller cap, the number of callers not shown).
  - `buildChangeGraph` follows callees three hops out and callers two hops in, within a per-symbol caller cap and a total cap. Its `edges` now also hold the edges into a changed symbol from its unchanged callers, and `contextSymbols` is replaced by `context`.
  - Unchanged callers within two hops of a `signature-changed` symbol are flagged `affectedBySignatureChange`.
  - `super(...)` links to the base class's constructor when it declares one, as `new` does.
  - `unresolvedEdges` lists only gaps that start in a changed symbol.

- 50bf984: Link Angular templates into the change graph, and move the Walkthrough schema to 0.8.0.

  - Schema 0.8.0 (breaking): `UnresolvedReason` gains `template-member`, for a template binding that names no member of a class using the template.
  - Component templates are parsed with `@angular/compiler` 21.2.27, bundled and pinned exactly; the reviewed repository's own copy is never loaded. Supported Node versions are now `^20.19.0 || ^22.12.0 || >=24.0.0`, as the compiler requires.
  - A changed template (or a changed class's inline `template:`) gets `call` and `reference` edges to the members its bindings call, read and write, inherited members included. A template is found as a caller of a changed member of its class, and as unchanged context with its class's line.
  - A class links to its own template and styles, and a shared template or styles file to each class using it.
  - `metadata.warnings` names each changed template that doesn't parse, and the pipes and child component elements a changed template uses, which are not linked yet.
  - Template and style links are read on every run, so a script-only diff also reports references that can't be linked.
  - `mapHunksToSymbols` returns `linkedResources`, which `buildChangeGraph` now requires; `ChangeGraph` gains `warnings`.

- b4244e8: Find entry points and order stories; move the Walkthrough schema to 0.9.0.

  - `findEntryPoints` returns the changed symbols no other changed symbol reaches, directly or through unchanged code, one per cycle nothing outside reaches, sorted by path, declaration position and name.
  - `orderStories` builds one story per entry point, after one per changed symbol shared by three or more stories, walking callees in call-site order. A symbol shown in an earlier story is a `shared-ref`, and every change is a full step exactly once.
  - Schema 0.9.0 (breaking): both `StoryStep` variants gain `depth` and an optional `via` (the unchanged symbols between a step and its parent); the step type values are the named set `StoryStepType`.
  - `ChangeGraph` gains the run-only `declarations` and `callSites` positions, which never enter the Walkthrough.

- 58f9747: Sort mechanical changes and test files out of the stories; move the Walkthrough schema to 0.10.0.

  - `bucketMechanical` now runs straight after `mapHunksToSymbols`, before the graph. It takes `projects` and returns `storyChanges`, the changes the graph, `findEntryPoints` and `orderStories` get, with `mechanicalChanges` and `testChanges`. Lockfiles, generated files, pure renames, config, formatting-only edits, files outside the program and lines outside any declaration are listed with their reason; every changed line is placed exactly once, and the stage throws if not.
  - Changed test files are linked to the changed symbols they import, whether or not the tsconfig includes them. Test files are never graph nodes: no edge goes into one and no caller is found in one, and `buildChangeGraph` throws if given a test-file change.
  - `LoadedSide` gains `resolveModule`, which resolves an import from any file of a checkout with the loader's own resolution.
  - Schema 0.10.0 (breaking): `MechanicalChange.reason` is the named set `MechanicalReason`, with the new `not-in-project` and `outside-declarations`; `MechanicalChange` gains an optional `oldFilePath` for a pure rename. `MechanicalChange` and `TestChange` move to their own files.

- 902fa16: Mechanical changes that can cover part of a file (`formatting-only`, `not-in-project` and `outside-declarations`) now list the lines they cover in `hunks`, so a file that is partly in a story says which lines are where. The Walkthrough schema goes to 0.11.0 (breaking for JSON consumers).
- 6e9cf4b: Readable text output by default, `--timings`, and end-to-end snapshots of every fixture.

  - `diffthread analyze` now prints a readable walkthrough by default: the compared commits, then the stories (steps indented by depth, each with its kind, change and first changed line, `via` the unchanged code in between, `shown in story N` for a shared step), mechanical changes with their line ranges, test changes, unresolved references and warnings. `--json` prints the Walkthrough JSON as before.
  - `--timings` prints how long each analysis stage took to stderr; stdout is unchanged, and nothing is printed when the run fails.
  - `analyze()` gains an optional `onStage` callback, called as each `AnalysisStage` starts, for progress or timing outside the Walkthrough. `AnalysisStage` is exported.
  - `changedLineNumbers(hunk)` is exported beside `DiffHunk`: the line numbers of a hunk's removed and added lines, numbered as the pipeline numbers them.

- fc07dd2: Read code with TypeScript 5.9, through ts-morph 27 (was TypeScript 5.5, through ts-morph 23).

  - tsconfigs using options or values added in TypeScript 5.6–5.9, such as `"module": "node20"` or `"target": "es2024"`, now load instead of stopping with "could not be read".
  - Under `"moduleResolution": "bundler"`, each import of an installed package gets the ESM or CommonJS types that TypeScript 5.9's own `tsc` would pick, including for packages whose `package.json` says `"type": "commonjs"`.
  - `@diffthread/core`: `LoadedSide.project` is a ts-morph 27 `Project`, a new major version of that type (breaking for code that uses it).

- df6d02e: A symbol that changed without a changed line of its own is now named, so a commented-out function no longer hides behind an unnamed leftover line. The Walkthrough schema goes to 0.12.0 (breaking for JSON consumers).

  - Reported by name: code commented out or back in, code that parses differently after an unbalanced backtick or brace, a later declarator whose shared `let` or `const` changed, a declaration on a line another symbol owns, and a method that changes class because only the lines around it moved.
  - Such a `SymbolChange` has empty `hunks` and a new `line`: where the symbol is declared. `hunks` was never empty before. The text output shows that line, followed by `no changed line of its own`.
  - The untouched members of a renamed class or namespace, and functions wrapped in a new namespace, are left out.
  - A symbol whose signature changed is never set aside as `formatting-only`, and neither is a class or namespace whose changed lines moved a member in or out.

- edb770f: Code that reads or writes a class property, accessor or enum is now linked to it.

  - Such a use is a `reference` edge, found from both ends: a changed property lists its readers, and a property or enum whose signature changed marks them as affected. Destructuring, literal keys (`service['limit']`) and `#private` names count too, and a union receiver links to every class in it.
  - A run-time key on an instance of a class in the repo (`service[key]`) is listed as unresolved, reason `dynamic-property-access`. Uses of plain data fields, lookups and `any` values are not listed.
  - A call whose callee is in parentheses or followed by `!` is no longer also listed as a reference.

- 5e609f6: A class without a constructor of its own now links to the constructor it inherits, so when a base constructor changes, the code that creates its subclasses is found and flagged. No schema change.

  - A class that declares no constructor gets a `call` edge to the nearest constructor up its `extends` chain. `new Y()` still links to `Y`, so the trace runs `new Y()` → `Y` → the constructor. Bases are followed by their type: mixins, parentheses, variables holding a class and unions all work.
  - A base whose constructor can't be known (`any`, a broken import, a constructor type, a parameter inside a mixin) is listed as an unresolved edge of the class that extends it. A base from a package or the standard library gives nothing.
  - `super(...)` into a base class without a constructor, abstract or not, links to that class instead of reporting an `abstract-member` gap. Through a mixin parameter it is now reported as `callback-parameter`.
  - The caller search of a changed constructor finds the subclasses that inherit it, and their `new` and `super(...)` sites one hop further.
  - From a changed constructor, only code that creates a subclass or calls `super(...)` into it is flagged `affectedBySignatureChange`; code that only names the subclass in a type or `instanceof` is shown but not flagged.
  - A caller that is shown but never searched for its own callers, such as a subclass past the caller cap, gets a `depth-limit` frontier entry.

- 055a56f: The Walkthrough now says where in TypeScript code each link and gap is made. The Walkthrough schema goes to 0.13.0 (breaking for JSON consumers).

  - New `edgeUses`, right after `unresolvedEdges`: one entry per edge that has a place in TypeScript code, links and gaps alike, with every use of it. A use has its `side` (`base` or `head`), `start` and `end`, each a 1-based line counted at `\n` only and a 0-based column in UTF-16 code units, so an LF and a CRLF checkout give the same numbers.
  - An edge lists its uses in head code; only an edge with none there, such as a call to a removed function, lists its uses in base code. Uses are unique and sorted.
  - Template bindings and a class's link to its template or styles have no entry yet: they never get a guessed position.
  - `Side`, `SourcePosition`, `EdgeUse` and `EdgeUses` are exported from `@diffthread/core`.
  - A React component rendered as `<Card>…</Card>` has two uses there, the opening and the closing tag.
  - Story order and the text output don't change.

- 96c5978: The Walkthrough now says where in Angular templates each link and gap is made, and every edge has an `edgeUses` entry. The Walkthrough schema goes to 0.14.0 (breaking for JSON consumers).

  - A template binding's uses are where the member's name is written: in the template file, or in the class file for an inline `template:`. A use in a template file one class links has the new `filePath`, that file's path on the use's own side.
  - A use whose place can't be confirmed, after an escape sequence in an inline template or an HTML entity earlier in the binding, has the new `exact: false` and covers the whole template: the literal with its quotes, or the whole template file. It is never a guessed position.
  - A class's link to its own template or styles has one use per `templateUrl`, `styleUrl` or `styleUrls` string that names the file.
  - A shared template or styles file's link back to each class that uses it has an entry with empty `uses`. Every other entry has at least one use.
  - Templates are parsed with Angular's `preserveWhitespaces: true`, so places in `{{ }}` keep their positions; what a template binds is unchanged.
  - Story order and the text output don't change.
  - Each `LinkedResource` from `mapHunksToSymbols` gains a required `entries`: for each linking class, the offsets of the decorator strings that name the file, in its class file on the side read. A `linkedResources` built by hand for `buildChangeGraph` needs it.

- e621792: List facts a reviewer can check about the changed code. Moves the Walkthrough schema to 0.15.0.

  - Schema 0.15.0 (breaking): new required `Walkthrough.facts`, a sorted list of `Fact`s, told apart by `kind`:
    - `callers-not-updated`: the symbol's signature changed and at least one direct caller did not. Callers past the caller cap count; those in a changed generated or config file don't.
    - `circular-dependency`: the link that closes a circle of calls and references, with the whole circle in `path`. Each closing link is listed once, with the shortest circle it closes.
    - `gap`: the symbol starts an entry of `unresolvedEdges`.
    - `widely-used`: three or more symbols use it, with their number in `users`. Callers past the caller cap count.
  - New exports: `Fact`, `FactKind` and `WIDELY_USED_THRESHOLD`, and the stage `findFacts` with its `FindFactsOptions`.
  - `ChangeGraph` gains the run-only `directCallers` (one `DirectCallers`, also exported, per changed symbol), which never enters the Walkthrough. A graph built by hand for `findEntryPoints`, `orderStories` or `findFacts` needs it.
  - `analyze()` reports one more stage, `find-facts`, so `--timings` prints one more line.
  - The readable text and the order of the stories don't change.

- a05fd5f: Give a page what it needs to show a change: the lines each symbol is on, and a package that holds the code. Moves the Walkthrough schema to 0.16.0.

  - Schema 0.16.0 (breaking): new required `Walkthrough.symbolRanges`, one `SymbolRanges` per changed symbol and per symbol of `context`, with every run of lines its code is on (`CodeRange`: the side, the file's path on that side, the first and last line). It comes from `ChangeGraph.symbolRanges`, which is required too.
  - New `buildReviewPackage()`: takes the options of `analyze()` and gives a `ReviewPackage`. That is the same Walkthrough, the text before and after of every file its symbols are in (`sources`, made of `FileCode` and `SideCode`), and the diff of every changed file it doesn't fully show, such as tests and lockfiles (`setAside`, made of `SetAsideFile`).
  - A file whose content can't be shown is listed with a `LeftOutReason`: `binary`, `too-large` (over `MAX_CONTENT_BYTES`, 1,000,000) or `not-utf-8`.
  - New stage `collectCode`, with its `CollectCodeOptions`. Only `buildReviewPackage()` runs it and reports it to `onStage`, as `collect-code` (`AnalysisStage.collectCode`), so `--timings` prints the same lines.
  - New entry point `@diffthread/core/types`: core's types, constants and pure helpers, without ts-morph or Node, for code that runs in a browser.
  - Fixed: in an Angular template file that starts with a byte-order mark, uses on the first line were one column too far to the right.
  - Fixed: on macOS and Windows, code in a file that was removed could be placed in a new file whose path differs only in letter case.
  - Fixed: an edit in a template or styles file was not tied to its component when the link writes the file's name in another Unicode form than the one it is stored in, such as an accent stored as a letter of its own.
  - A linked template or styles file that can't be read now gives a warning, since its lines are not known.
  - The readable text and the order of the stories don't change.

- 03d2331: Mark the changed code that no changed test imports. Moves the Walkthrough schema to 0.17.0.

  - Schema 0.17.0 (breaking): `Fact` gains the kind `no-changed-test`, for a changed symbol that no added or modified test file imports. Import declarations, `import()`, `require()`, import types and `export … from` count, also through re-exports and exported objects. Removed code, templates, stylesheets and a file's loose code never have it.
  - Schema 0.17.0 (breaking): new required `Walkthrough.unresolvedTestImports`, the imports in those tests that couldn't be followed. While it has an entry, no symbol has the fact, since the import could be of any of them.
  - New exports: `UnresolvedTestImport` and `ChangedTestImports`. `BucketMechanicalResult` gains `changedTests`, and `FindFactsOptions` needs it.
  - A changed test that imports a namespace, a file under one name (`export * as`), or the value of an `export =`, `module.exports =` or `export default a.b` is now linked to that code in `testChanges`.
  - The page of `diffthread view` shows the fact on the overview, on detailed cards and in the code panel, and "Show only" picks out those cards. It is not a warning, and the page says what it doesn't mean: older tests may still cover the code. When the mark can't be given, the map says so too, and the overview says which imports are the reason.

- 8b35ae5: Calls to the setter of React's `useState` are no longer listed as gaps.

  - In `const [open, setOpen] = useState(false)`, `setOpen` is React's own function, so a call to it gives no edge, like any other call into a package. It was an unresolved edge with the reason `local-variable`. Code whose only gaps were such calls no longer has the fact `gap`, and the counts in the text output and on the page of `diffthread view` follow.
  - It counts only when the same file imports `useState` or React from `react`, and takes the setter straight out of the call into a `const`. Every other call with the reason `local-variable` is still listed: the setters of the repository's own hooks, `dispatch` of `useReducer`, and what `useCallback`, a ref or a `Map` gives back.
  - The schema stays 0.17.0.

- a976099: Ready for the first release on npm.

  - `diffthread --version` prints the version of the installed package.
  - Each package has a README, and `@diffthread/core` and `@diffthread/vcs-git` hold only the compiled code and LICENSE, without their source, tests and build info.
  - `@diffthread/vcs-git` names the Node versions it runs on.

### Patch Changes

- 3d0b0d5: A changed blank line is no longer shown on its own: it goes with the code it touches.

  - A blank line between or around added or removed code joins that code, above first. A class whose only changes were such blank lines, between methods it gained or lost, no longer gets a step or a `formatting-only` entry, and stray blank top-level lines no longer make `outside-declarations` entries.
  - A blank piece with no changed code beside it also shows its nearest unchanged line of code; when none can be reached, it joins the changed code next to it.
  - A step's location in the text output is its first changed line with code.
