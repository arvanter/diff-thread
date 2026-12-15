---
'@diffthread/core': minor
'diffthread': minor
---

Readable text output by default, `--timings`, and end-to-end snapshots of every fixture.

- `diffthread analyze` now prints a readable walkthrough by default: the compared commits, then the stories (steps indented by depth, each with its kind, change and first changed line, `via` the unchanged code in between, `shown in story N` for a shared step), mechanical changes with their line ranges, test changes, unresolved references and warnings. `--json` prints the Walkthrough JSON as before.
- `--timings` prints how long each analysis stage took to stderr; stdout is unchanged, and nothing is printed when the run fails.
- `analyze()` gains an optional `onStage` callback, called as each `AnalysisStage` starts, for progress or timing outside the Walkthrough. `AnalysisStage` is exported.
- `changedLineNumbers(hunk)` is exported beside `DiffHunk`: the line numbers of a hunk's removed and added lines, numbered as the pipeline numbers them.
