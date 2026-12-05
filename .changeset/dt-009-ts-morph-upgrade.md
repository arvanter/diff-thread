---
'@diffthread/core': minor
'diffthread': patch
---

Read code with TypeScript 5.9, through ts-morph 27 (was TypeScript 5.5, through ts-morph 23).

- tsconfigs using options or values added in TypeScript 5.6–5.9, such as `"module": "node20"` or `"target": "es2024"`, now load instead of stopping with "could not be read".
- Under `"moduleResolution": "bundler"`, each import of an installed package gets the ESM or CommonJS types that TypeScript 5.9's own `tsc` would pick, including for packages whose `package.json` says `"type": "commonjs"`.
- `@diffthread/core`: `LoadedSide.project` is a ts-morph 27 `Project`, a new major version of that type (breaking for code that uses it).
