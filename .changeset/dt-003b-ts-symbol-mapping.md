---
'@diffthread/core': minor
'diffthread': minor
---

Map every TypeScript hunk to the symbol it changes, and move the Walkthrough schema to 0.4.0.

- Schema 0.4.0 (breaking):
  - `SymbolChange` is a union on `change`: `added` carries `signatureAfter`, `removed` carries `signatureBefore`, `modified` carries `signature`, `signature-changed` carries both. `hunks` is never empty, and `oldFilePath` records a renamed file's base-side path.
  - `SymbolKind` gains `property` (class properties) and `module` (a file's loose top-level logic).
