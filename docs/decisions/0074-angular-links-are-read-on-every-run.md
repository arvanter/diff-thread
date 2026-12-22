# Angular links are read on every run

- **Status:** Accepted
- **Date:** 2026-12-12.
- Supersedes part of [0040 Angular templates and styles: linked resources](0040-angular-templates-and-styles-linked-resources.md): links are read on every run, the template text is read and parsed, and Angular-specific code is two files

## Context and Problem Statement

Not recorded.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** links are now read on every run, not only when
the diff changes a file that is not a script file, so script-only diffs
also get no-longer-linkable warnings; the template text is now read and
parsed; and Angular-specific code is two files, not one
(`angular-template-bindings` beside `angular-resource-links`). See
"Bundled Angular compiler" and "Angular template edges" (2026-12-12).
