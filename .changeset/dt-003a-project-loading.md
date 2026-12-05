---
'@diffthread/core': minor
'diffthread': minor
---

Load the base and head TypeScript projects, with package imports resolved from your checkout.

- New `loadProjects` stage: loads the same tsconfig in both revisions. `analyze()` takes a `project` option, repo-relative and defaulting to `tsconfig.json`. Clear errors when the tsconfig is missing on either side, references-only, matches no files or is invalid.
- Package imports and tsconfig `extends`/`types` packages resolve from your checkout's `node_modules`. Relative imports and `paths` aliases stay inside the revision. Nothing resolves from outside the repository, and each import gets the ESM or CommonJS types that match its own file.
- Loading runs in chunks, so an abort (Ctrl-C) stops it between chunks.
- If a package import stays unresolved and no `node_modules` exists from the tsconfig's directory up to the repository root, analysis stops with "dependencies are not installed in your checkout". A `paths` alias or a `#` subpath import that fails never triggers this error. Otherwise, unresolved package imports appear in `metadata.warnings`, sorted and labelled with the side.
- `Walkthrough.metadata.project` records the tsconfig analysed. It is a new required field, so the Walkthrough schema version goes to `0.3.0` (breaking).

`diffthread`: new `--project <path>` option for `analyze`.
