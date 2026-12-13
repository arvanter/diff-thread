---
'@diffthread/core': minor
'diffthread': minor
---

Find entry points and order stories; move the Walkthrough schema to 0.9.0.

- `findEntryPoints` returns the changed symbols no other changed symbol reaches, directly or through unchanged code, one per cycle nothing outside reaches, sorted by path, declaration position and name.
- `orderStories` builds one story per entry point, after one per changed symbol shared by three or more stories, walking callees in call-site order. A symbol shown in an earlier story is a `shared-ref`, and every change is a full step exactly once.
- Schema 0.9.0 (breaking): both `StoryStep` variants gain `depth` and an optional `via` (the unchanged symbols between a step and its parent); the step type values are the named set `StoryStepType`.
- `ChangeGraph` gains the run-only `declarations` and `callSites` positions, which never enter the Walkthrough.
