---
'@diffthread/core': minor
'diffthread': minor
---

Give a page what it needs to show a change: the lines each symbol is on, and a package that holds the code. Moves the Walkthrough schema to 0.16.0.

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
