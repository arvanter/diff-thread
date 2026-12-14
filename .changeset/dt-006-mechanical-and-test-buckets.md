---
'@diffthread/core': minor
'diffthread': minor
---

Sort mechanical changes and test files out of the stories; move the Walkthrough schema to 0.10.0.

- `bucketMechanical` now runs straight after `mapHunksToSymbols`, before the graph. It takes `projects` and returns `storyChanges`, the changes the graph, `findEntryPoints` and `orderStories` get, with `mechanicalChanges` and `testChanges`. Lockfiles, generated files, pure renames, config, formatting-only edits, files outside the program and lines outside any declaration are listed with their reason; every changed line is placed exactly once, and the stage throws if not.
- Changed test files are linked to the changed symbols they import, whether or not the tsconfig includes them. Test files are never graph nodes: no edge goes into one and no caller is found in one, and `buildChangeGraph` throws if given a test-file change.
- `LoadedSide` gains `resolveModule`, which resolves an import from any file of a checkout with the loader's own resolution.
- Schema 0.10.0 (breaking): `MechanicalChange.reason` is the named set `MechanicalReason`, with the new `not-in-project` and `outside-declarations`; `MechanicalChange` gains an optional `oldFilePath` for a pure rename. `MechanicalChange` and `TestChange` move to their own files.
