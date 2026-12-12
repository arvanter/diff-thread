---
'@diffthread/core': minor
'diffthread': minor
---

Link Angular templates into the change graph, and move the Walkthrough schema to 0.8.0.

- Schema 0.8.0 (breaking): `UnresolvedReason` gains `template-member`, for a template binding that names no member of a class using the template.
- Component templates are parsed with `@angular/compiler` 21.2.27, bundled and pinned exactly; the reviewed repository's own copy is never loaded. Supported Node versions are now `^20.19.0 || ^22.12.0 || >=24.0.0`, as the compiler requires.
- A changed template (or a changed class's inline `template:`) gets `call` and `reference` edges to the members its bindings call, read and write, inherited members included. A template is found as a caller of a changed member of its class, and as unchanged context with its class's line.
- A class links to its own template and styles, and a shared template or styles file to each class using it.
- `metadata.warnings` names each changed template that doesn't parse, and the pipes and child component elements a changed template uses, which are not linked yet.
- Template and style links are read on every run, so a script-only diff also reports references that can't be linked.
- `mapHunksToSymbols` returns `linkedResources`, which `buildChangeGraph` now requires; `ChangeGraph` gains `warnings`.
