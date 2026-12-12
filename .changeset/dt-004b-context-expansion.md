---
'@diffthread/core': minor
'diffthread': minor
---

Load the unchanged code around a change, mark where loading stopped, and move the Walkthrough schema to 0.7.0.

- Schema 0.7.0 (breaking): the Walkthrough gains `context` (`ContextGraph`): the unchanged symbols loaded around the changes (`ContextSymbol`, each with its hop distances, its line and `affectedBySignatureChange`), the edges between two of them, and the `frontier` (`FrontierEntry`, with `FrontierReason` `depth-limit`, `caller-cap` or `total-cap`, the line and, for a caller cap, the number of callers not shown).
- `buildChangeGraph` follows callees three hops out and callers two hops in, within a per-symbol caller cap and a total cap. Its `edges` now also hold the edges into a changed symbol from its unchanged callers, and `contextSymbols` is replaced by `context`.
- Unchanged callers within two hops of a `signature-changed` symbol are flagged `affectedBySignatureChange`.
- `super(...)` links to the base class's constructor when it declares one, as `new` does.
- `unresolvedEdges` lists only gaps that start in a changed symbol.
