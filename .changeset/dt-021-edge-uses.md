---
'@diffthread/core': minor
'diffthread': minor
---

The Walkthrough now says where in TypeScript code each link and gap is made. The Walkthrough schema goes to 0.13.0 (breaking for JSON consumers).

- New `edgeUses`, right after `unresolvedEdges`: one entry per edge that has a place in TypeScript code, links and gaps alike, with every use of it. A use has its `side` (`base` or `head`), `start` and `end`, each a 1-based line counted at `\n` only and a 0-based column in UTF-16 code units, so an LF and a CRLF checkout give the same numbers.
- An edge lists its uses in head code; only an edge with none there, such as a call to a removed function, lists its uses in base code. Uses are unique and sorted.
- Template bindings and a class's link to its template or styles have no entry yet: they never get a guessed position.
- `Side`, `SourcePosition`, `EdgeUse` and `EdgeUses` are exported from `@diffthread/core`.
- A React component rendered as `<Card>…</Card>` has two uses there, the opening and the closing tag.
- Story order and the text output don't change.
