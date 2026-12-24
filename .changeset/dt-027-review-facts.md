---
'@diffthread/core': minor
'diffthread': minor
---

List facts a reviewer can check about the changed code. Moves the Walkthrough schema to 0.15.0.

- Schema 0.15.0 (breaking): new required `Walkthrough.facts`, a sorted list of `Fact`s, told apart by `kind`:
  - `callers-not-updated`: the symbol's signature changed and at least one direct caller did not. Callers past the caller cap count; those in a changed generated or config file don't.
  - `circular-dependency`: the link that closes a circle of calls and references, with the whole circle in `path`. Each closing link is listed once, with the shortest circle it closes.
  - `gap`: the symbol starts an entry of `unresolvedEdges`.
  - `widely-used`: three or more symbols use it, with their number in `users`. Callers past the caller cap count.
- New exports: `Fact`, `FactKind` and `WIDELY_USED_THRESHOLD`, and the stage `findFacts` with its `FindFactsOptions`.
- `ChangeGraph` gains the run-only `directCallers` (one `DirectCallers`, also exported, per changed symbol), which never enters the Walkthrough. A graph built by hand for `findEntryPoints`, `orderStories` or `findFacts` needs it.
- `analyze()` reports one more stage, `find-facts`, so `--timings` prints one more line.
- The readable text and the order of the stories don't change.
