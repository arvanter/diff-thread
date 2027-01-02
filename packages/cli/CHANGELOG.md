# diffthread

## 0.5.0

### Minor Changes

- 91299e6: Review one piece of code after the other: “✓ Next”, above the map and in the code panel, marks what is picked as reviewed and goes to the next piece that isn’t. Cards and files on that map have a check box, and a closed file shows one square for each piece of changed code. What stood above that map now fits in one row, with a “View” button for its choices, where “Moving light” is now called “Shimmer”, and the head of the code panel has icons with tooltips. The map now opens with the boxes of files. A story or a warning from the overview still opens on the map by story, and “Back to Files” leads back from there; the map by folder can’t be chosen any more. “View” also has the theme of the page: that of the system, light or dark.

### Patch Changes

- 98afaa2: Hidden characters in a name or a path can no longer steer your terminal. Control characters are now written out in warnings, in the note about a browser that could not be opened and in all of `--json`, and characters that change the direction of the text or start a line everywhere. The JSON reads back as the same text.

## 0.4.0

### Minor Changes

- 5847569: Open a branch or a pull request with one word: `diffthread view my-branch`, `diffthread view 192`, or `diffthread view` for the branch you are on. `diffthread analyze` takes the same. `--base` is no longer required: a change is compared with the main branch. Without `--project`, DiffThread now takes the nearest tsconfig that holds the changed code instead of `tsconfig.json` at the top, and asks when the change is in several projects. Where nobody can answer, such as in CI, it stops and lists them, so a script may need `--project`.

### Patch Changes

- Updated dependencies [5847569]
  - @diffthread/core@0.3.0
  - @diffthread/vcs-git@0.3.0

## 0.3.0

### Minor Changes

- 8d70aee: On the map with boxes of files, a box opens in its place: press “+” to see its cards, and the lines between its files. A change starts with every box open when all of it can be read in the window.
- e348aae: On the map with boxes of files, boxes, files and cards move visibly to their new place when a box opens or closes. On every map, the map slides to the next piece of code. In the overview, in the code panel and on the map with boxes of files, links now say “referenced by” and “references” in place of “used by” and “uses”. The text output of `diffthread analyze` says “references” too, so a script that reads that text may need a change.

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

- f9da4be: New command: `diffthread view` serves DiffThread's page from your own machine and opens it in your browser, until Ctrl-C.

  - It listens on `127.0.0.1` only, on a free port, and answers only its own page: the address holds a key made new for each run, and a request with any other `Host`, `Origin` or key is refused.
  - `--no-open` only prints the address. If no browser can be opened, it prints a note and keeps serving.
  - The page ships inside the package, with the licenses of the packages it bundles in `dist/page/THIRD-PARTY-NOTICES.md`, so nothing is downloaded at run time.
  - The package now holds only the compiled CLI, the page and LICENSE, without its source, tests and build info.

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

- ed9037d: `diffthread view` analyses a change and shows it. It takes `--base` (required), `--head`, `--repo-id` and `--project`, as `analyze` does.

  - **Overview:** the two refs, how many pieces of code changed, in how many stories and lines; the warnings (callers not updated, circular dependency, gap) with what each means and where each piece of code is; code that is widely used; and the stories in reading order, with their size, their warnings and the stories they are tied to.
  - **Gaps:** the calls, uses and types that couldn't be followed, by reason, each with its file and lines; the limits on the run; and changes that fit nowhere.
  - **Set aside:** the changed files and lines that no story shows, by reason, with the code each changed test covers and both paths of a renamed file.
  - While the analysis runs, the command says on stderr what it is doing. An analysis that fails gives the error and exit code of `analyze`, and Ctrl-C during it ends with 130; once the page is served, Ctrl-C ends with 0.
  - Names, paths and messages of the reviewed change are shown as text. Characters that hide or reorder text are written out, such as `\u{202e}`.
  - Everything on the page works by keyboard, in light and dark.

- 582a1d7: The page of `diffthread view` has a map of the change.

  - **Stories and cards:** each story is a box, with a card for each changed piece of code in reading order and lines between them. Unchanged code on the way has a dashed card, and code that another story shows has a tag that goes there.
  - **Moving and zooming:** by dragging, scrolling and pinching, with buttons, or with the keyboard.
  - **Compact or detailed cards:** detailed ones also show the file and line, the kind of change, the lines added and removed, the warnings with what couldn't be followed, and where loading stopped.
  - **Show only** the cards with one kind of warning, or code that is widely used; the others are dimmed.
  - **Other links:** a button draws the links between a story's cards that are not part of the reading order.
  - A change of more than 20 pieces starts with its stories closed; each says its size and its warnings.
  - The overview leads to the map: open it at a story, or with one kind of fact picked, such as widely used code.
  - What was chosen on the map lasts while the page is open.

- 6b4053e: The page of `diffthread view` shows the code before and after the change, beside the map.

  - **Open it** from a card on the map, a fact in the overview, a gap in the gaps section, or the list of all changed pieces in reading order. The map stays in sight, with the card whose code is open marked on it.
  - **What it says:** the piece's full name, place and story, how it changed, its warnings in words, and what is special about it, such as a renamed file or unchanged code on the way.
  - **The code** has the line numbers of each side and signs next to the colors. A changed line that belongs to another piece says whose it is, and each gap is labeled at its line, with what couldn't be followed and why.
  - **More of the file:** open the lines above, below or between, or the whole file.
  - **What it uses, and what uses it:** each opens its own code, with a way back to where you were. "Next" and "Previous" go through the change in reading order.
  - **One column or side by side,** wider or narrower by dragging or with the arrow keys, and full screen. The line you are reading stays where it is.
  - **Set-aside files and changes that fit nowhere** open their changed lines in their own list.
  - Characters that hide or reorder text, and unusual spaces, are written out and stand out from the code.
  - Files of up to 1 MB, the largest that are collected, open quickly.

- 3760afe: The page of `diffthread view` lets you follow a path through the change.

  - **On the map:** pick a card to light up everything it leads to and everything that leads to it, or "Path" in a story for the story and everything it leads to, also through unchanged code and into other stories. The rest is dimmed. A line of text says how much is on the path and where it may go on.
  - **A link** opens the code at the exact place where one piece uses the other, picked by its line on the map or its line numbers in the code panel. Each place says how the code is used there and whether that line changed, and "Next place" goes on to the others.
  - **A circular dependency** is written out on the card where it closes (`a → b → a`). Pick it to light up the whole circle in a color and line of its own, and to see the line that makes each step.
  - "Clear the path", Escape, or a press on an empty part of the map lights up everything again.
  - All of it works by keyboard and with a screen reader, and nothing is told by color alone.

- a7f91dc: The page of `diffthread view` lets you mark code as reviewed and open it in your editor.

  - **"Mark as reviewed"** in the code panel puts a check mark on the card, also where another story shows the same code. From the first mark on, each story and the whole change say how much is reviewed. Marks last until the page is closed or loaded again; nothing is saved.
  - **"Open in editor"** opens the file in your copy of the repository, at the line the panel shows. If your copy differs from the code under review, it still opens, and the page says that the line may be off. The button is off, with the reason, for removed code, for a file whose text is not part of the review, for a file that is not in your copy, and for a link that leads out of the repository.
  - To choose the editor, set `LAUNCH_EDITOR` to its command, such as `code`. Editors that run in a terminal can't be opened from the page, nor on Windows files on a network drive or with a `%` in their path.
  - The server opens only files that the review shows, by their number, and only for a request with the key and the origin of its page. It never starts an editor from a folder of the reviewed repository.

- 03d2331: Mark the changed code that no changed test imports. Moves the Walkthrough schema to 0.17.0.

  - Schema 0.17.0 (breaking): `Fact` gains the kind `no-changed-test`, for a changed symbol that no added or modified test file imports. Import declarations, `import()`, `require()`, import types and `export … from` count, also through re-exports and exported objects. Removed code, templates, stylesheets and a file's loose code never have it.
  - Schema 0.17.0 (breaking): new required `Walkthrough.unresolvedTestImports`, the imports in those tests that couldn't be followed. While it has an entry, no symbol has the fact, since the import could be of any of them.
  - New exports: `UnresolvedTestImport` and `ChangedTestImports`. `BucketMechanicalResult` gains `changedTests`, and `FindFactsOptions` needs it.
  - A changed test that imports a namespace, a file under one name (`export * as`), or the value of an `export =`, `module.exports =` or `export default a.b` is now linked to that code in `testChanges`.
  - The page of `diffthread view` shows the fact on the overview, on detailed cards and in the code panel, and "Show only" picks out those cards. It is not a warning, and the page says what it doesn't mean: older tests may still cover the code. When the mark can't be given, the map says so too, and the overview says which imports are the reason.

- c43413e: The map of `diffthread view` can be grouped by folder.

  - **"By folder"** puts the map's cards in a box for each folder, with each piece of code once, to show which parts of the repository a change ties together. The same button goes back to the stories. The kind of cards, "Show only" and the path you follow stay; each way to group keeps its own open boxes and place.
  - **"Level up" and "Level down"** make the folders larger or smaller, and the page says which level it shows.
  - **Links between folders:** under its name a folder says which folders it uses, with the number of links. Pick one, or its line, to light up those links. While both folders are open, each link has a line of its own, which opens the code at the exact place.
  - Each folder says how much of the change is in it and its warnings, also when it is closed. A change of more than 20 pieces starts with its folders closed.
  - The page says that this map covers the change and the code near it, not the whole repository.
  - All of it works by keyboard and with a screen reader, and nothing is told by color alone.

- 8b35ae5: Calls to the setter of React's `useState` are no longer listed as gaps.

  - In `const [open, setOpen] = useState(false)`, `setOpen` is React's own function, so a call to it gives no edge, like any other call into a package. It was an unresolved edge with the reason `local-variable`. Code whose only gaps were such calls no longer has the fact `gap`, and the counts in the text output and on the page of `diffthread view` follow.
  - It counts only when the same file imports `useState` or React from `react`, and takes the setter straight out of the call into a `const`. Every other call with the reason `local-variable` is still listed: the setters of the repository's own hooks, `dispatch` of `useReducer`, and what `useCallback`, a ref or a `Map` gives back.
  - The schema stays 0.17.0.

- 0e6e40e: The map can show the files of a change in boxes, with the files that use each other in one box.
- 99e72c9: The map with boxes of files says which lines run behind boxes, in a list of the two boxes of each.
- 1445802: On the map with boxes of files, a press on the name of a box, or on a file, shows what uses it, what it uses, and what is further on.
- f6a4d6c: A light shows in which direction the links of a pick go. “Moving light” above the map stops it.
- 52bf406: A press on a file of the map lists its pieces of code beside the map.
- a6d07f4: A press on a line of the map lists the links behind it, and each leads to the exact lines.
- 782a679: A line of the map stands out under the mouse, with the two boxes it links.
- b563b07: A line of the map can be reached with the keyboard from both its boxes, and a screen reader hears what it links.
- 47d058c: In windows from 880 pixels on, the button for lines behind boxes stands on the map, and the tools above the boxes of files stay in one row. In narrower ones that button is among the tools. “Compact” and “Detailed” keep the file in the middle of the map in its place, unless the map would else end beside empty space.
- a976099: Ready for the first release on npm.

  - `diffthread --version` prints the version of the installed package.
  - Each package has a README, and `@diffthread/core` and `@diffthread/vcs-git` hold only the compiled code and LICENSE, without their source, tests and build info.
  - `@diffthread/vcs-git` names the Node versions it runs on.

### Patch Changes

- Stopping a run just as git makes a worktree no longer leaves a folder in `.git/worktrees`.
- fc07dd2: Read code with TypeScript 5.9, through ts-morph 27 (was TypeScript 5.5, through ts-morph 23).

  - tsconfigs using options or values added in TypeScript 5.6–5.9, such as `"module": "node20"` or `"target": "es2024"`, now load instead of stopping with "could not be read".
  - Under `"moduleResolution": "bundler"`, each import of an installed package gets the ESM or CommonJS types that TypeScript 5.9's own `tsc` would pick, including for packages whose `package.json` says `"type": "commonjs"`.
  - `@diffthread/core`: `LoadedSide.project` is a ts-morph 27 `Project`, a new major version of that type (breaking for code that uses it).

- 3d0b0d5: A changed blank line is no longer shown on its own: it goes with the code it touches.

  - A blank line between or around added or removed code joins that code, above first. A class whose only changes were such blank lines, between methods it gained or lost, no longer gets a step or a `formatting-only` entry, and stray blank top-level lines no longer make `outside-declarations` entries.
  - A blank piece with no changed code beside it also shows its nearest unchanged line of code; when none can be reached, it joins the changed code next to it.
  - A step's location in the text output is its first changed line with code.

- c3d1f00: The page of `diffthread view` shows more clearly what can be pressed and what is on.

  - Buttons, cards, boxes and the open tab have a frame that can be seen, in light and in dark colors. What a path or "Show only" leaves out keeps a soft one, and lines that only separate are as soft as before.
  - A button that is on is filled with the color of words, now also the one for the path of a story and the row of a link between folders. Only a circular dependency on a card has a ring, as before. Blue is left for where you are, for the path, and for "Open the map", the one button that is blue.
  - In light and dark colors, the lines of what isn't on the path you follow are a little fainter. The names of code that didn't change are quieter.
  - In high contrast colors, every word of what is left out by a path or by "Show only" is gray, and the page uses the colors of your system for everything else.

- d661742: The page of `diffthread view` has fewer sizes, so the same kind of thing looks the same everywhere.

  - Texts have one of seven sizes, and spaces one of seven. Words on buttons keep their size.
  - The section tabs take a little less height, so the map starts higher in the window.
  - A link on a line of its own, and the grip between the map and the code, are easier to press.

- ba3b6a0: The map stays still when you go to something that is all in sight already, also when that is near an edge.
- 1029bc5: The boxes of files on the map stand in better places, so that fewer lines cross and the map fits a little larger.
- effc221: On the map with boxes of files, Tab stops at each box too, and the arrow keys go to the nearest box or file.
- b7cc0f9: On a small map with boxes of files, the dots of a line no longer run together, so that it doesn't look like a pale solid one.
- b3cd6ce: A file on the map has a dark frame under the mouse, and its blue frame on its own edge while it is held down or has the focus.
- 7eed3b4: On the map with boxes of files, the legend explains the colors of a pick, and a pick stays in its place when the cards change between compact and detailed. The second press of a double click on a card, a file or a box does nothing.
- Updated dependencies [3a3fd5c]
- Updated dependencies [a0bebb1]
- Updated dependencies [b81a6a7]
- Updated dependencies [7a21d81]
- Updated dependencies [3196eeb]
- Updated dependencies [4848114]
- Updated dependencies [014bca0]
- Updated dependencies [b1c40f0]
- Updated dependencies [50bf984]
- Updated dependencies [b4244e8]
- Updated dependencies [58f9747]
- Updated dependencies [902fa16]
- Updated dependencies [6e9cf4b]
- Updated dependencies [fc07dd2]
- Updated dependencies [df6d02e]
- Updated dependencies [edb770f]
- Updated dependencies [5e609f6]
- Updated dependencies [055a56f]
- Updated dependencies [3d0b0d5]
- Updated dependencies [96c5978]
- Updated dependencies [e621792]
- Updated dependencies [a05fd5f]
- Updated dependencies [03d2331]
- Updated dependencies [8b35ae5]
- Updated dependencies [a976099]
  - @diffthread/core@0.2.0
  - @diffthread/vcs-git@0.2.0
