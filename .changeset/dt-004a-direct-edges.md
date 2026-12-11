---
'@diffthread/core': minor
'diffthread': minor
---

Link each changed symbol to the repo code it calls, references and uses as a type, and move the Walkthrough schema to 0.6.0.

- Schema 0.6.0 (breaking for TypeScript code that builds edges): an unresolved edge's `reason` is one of a named set, `UnresolvedReason`: `interface-member`, `abstract-member`, `injection-token`, `callback-parameter`, `callback-property`, `local-variable`, `dynamic-property-access`, `any-typed`, `no-symbol`, `unresolved-import` and `dependency-import-unresolved`. The JSON strings are plain strings as before.
- `EdgeKind` and `UnresolvedReason` are exported as constants listing their values.
- Calls into installed packages and the TypeScript lib files give no edge. A call or type that can't be resolved, including one through an import that doesn't resolve or a package re-export of a package that isn't installed, gives an unresolved edge with its reason.
- `buildChangeGraph` takes the parsed `files` and an optional `signal`, and also returns each change's parameter and return type annotations.
