# Angular template discovery is part of M1

- **Status:** Accepted
- **Date:** 2026-12-02 (DT-002).
- Partly superseded by [0040 Angular templates and styles: linked resources](0040-angular-templates-and-styles-linked-resources.md): the Gaps, Locale strings and Which compiler bullets

## Context and Problem Statement

**Why:** on the Angular PRs measured, most of the change lived in
templates and locale files the TypeScript graph cannot see, so a story
missed what the PR was about. Decorator linking found 125 of 125
templates; bindings resolved with no real gaps; the missing story
appeared (DT-002, Q9). File-name matching was rejected as a floating
heuristic.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** M1 links each Angular component's template and style files
through its `@Component` decorator (`templateUrl`, `styleUrls`), never by
file name, and parses templates with Angular's own template parser so
bindings become edges into component members. Template and style hunks
attribute to their component (story 3); template binding edges join the
graph (story 4).

- **Schema:** a template binding edge and a template or style hunk on a
  component are new to the Walkthrough (a new edge kind or attribution
  rule): a breaking change with a `SCHEMA_VERSION` bump and a
  `docs/data-model.html` update in stories 3–4.
- **Gaps:** a component whose template can't be linked (a computed
  `templateUrl`, a missing file) and a template read that doesn't resolve
  to a member become unresolved edges or unclassified changes with a
  reason, never dropped.
- **Locale strings:** not committed here. The spike only showed exact key
  matches on changed template lines; keys used from TypeScript, keys
  shared by several components and unmatched locale hunks need a design,
  which story 3's plan makes or defers.
- **Which compiler:** story 3's plan chooses between the reviewed repo's
  installed `@angular/compiler` and one bundled with DiffThread. The
  installed one runs package code from the reviewed repo's
  `node_modules`, the reason "C# analyser: Roslyn from static project
  files" rejected MSBuild evaluation and "DiffThread never runs package
  install or restore" avoids scripts. Prefer bundling, as with
  TypeScript (ts-morph's own compiler analyses repos on other TypeScript
  versions); a bundled compiler is a new dependency, which needs a Stack
  Reference row in CLAUDE.md and its own entry here.
