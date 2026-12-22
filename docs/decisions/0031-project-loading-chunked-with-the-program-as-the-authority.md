# Project loading: chunked, with the program as the authority

- **Status:** Accepted
- **Date:** 2026-12-04 (DT-003a).

## Context and Problem Statement

**Why:** a plain load blocks the event loop for the whole load, so Ctrl-C
can't stop it. On the Angular repo measured, the chunked load gives the
same 1,499 files and the same diagnostics as a plain load, takes about
1.5–1.7 s per side (level with a plain load, warm disk) and never blocks
for more than 0.38 s, including the program and checker build.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** each side's Project is created from the parsed tsconfig
options (never the tsconfig path, so ts-morph doesn't parse it a second
time without the checkout-aware host). Its files are then parsed in chunks
of 50: the config's file names, the `types` entries (or the automatic
type packages) and, breadth-first, every TypeScript-extension file they
import or reference. Between chunks the loader yields to the event loop
and checks the abort signal. Then the program and checker are built once.
Base loads fully before head. Lib files are not pre-parsed: ts-morph
serves them from its own in-memory lib folder, and adding them by path
would make them program roots.
ts-morph makes every cached source file a program root, so pre-parsed
dependency files lose their "from an external library" flag,
`project.getSourceFiles()` includes `node_modules`, and the program's file
order follows the walk (deterministic, but it can differ from `tsc`).
Later stages therefore find project files through
`LoadedSide.projectFiles` (inside the worktree, not under `node_modules`,
not lib files) and never through `getSourceFiles()` or
`isFromExternalLibrary()`. The program stays the authority: a dependency
the walk misses (an implicit `tslib` import, a JSX runtime) is parsed
during the program build, which only blocks a little longer.
