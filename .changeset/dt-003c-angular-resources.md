---
'@diffthread/core': minor
'diffthread': minor
---

Attribute changed Angular template and style files to the component that links them through `@Component`, and move the Walkthrough schema to 0.5.0.

- Schema 0.5.0 (breaking): `SymbolKind` gains `template` and `styles`. A component's linked template and style files are the symbols `Class.<template>` and `Class.<styles>` in the component's file; a template or style file linked by several components is its own symbol, `<template>` or `<styles>`, in that file.
- A `templateUrl`, `styleUrl` or `styleUrls` entry that can't be linked (not a string literal, missing, outside the repository) is a warning in `metadata.warnings`, naming the component and the reason.
- Locale files and other files nothing links stay unattributed hunks (`not-in-project`).
- `SymbolKind`, `ChangeKind` and `FileDiffStatus` are also exported as constants listing their values; the JSON strings are unchanged.
