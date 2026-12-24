---
'@diffthread/core': minor
'diffthread': minor
---

Mark the changed code that no changed test imports. Moves the Walkthrough schema to 0.17.0.

- Schema 0.17.0 (breaking): `Fact` gains the kind `no-changed-test`, for a changed symbol that no added or modified test file imports. Import declarations, `import()`, `require()`, import types and `export … from` count, also through re-exports and exported objects. Removed code, templates, stylesheets and a file's loose code never have it.
- Schema 0.17.0 (breaking): new required `Walkthrough.unresolvedTestImports`, the imports in those tests that couldn't be followed. While it has an entry, no symbol has the fact, since the import could be of any of them.
- New exports: `UnresolvedTestImport` and `ChangedTestImports`. `BucketMechanicalResult` gains `changedTests`, and `FindFactsOptions` needs it.
- A changed test that imports a namespace, a file under one name (`export * as`), or the value of an `export =`, `module.exports =` or `export default a.b` is now linked to that code in `testChanges`.
- The page of `diffthread view` shows the fact on the overview, on detailed cards and in the code panel, and "Show only" picks out those cards. It is not a warning, and the page says what it doesn't mean: older tests may still cover the code. When the mark can't be given, the map says so too, and the overview says which imports are the reason.
