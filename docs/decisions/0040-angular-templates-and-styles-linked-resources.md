# Angular templates and styles: linked resources

- **Status:** Accepted
- **Date:** 2026-12-06 (DT-003c).
- Partly superseded by [0074 Angular links are read on every run](0074-angular-links-are-read-on-every-run.md): links are read on every run, the template text is read and parsed, and Angular-specific code is two files
- Supersedes part of [0030 Angular template discovery is part of M1](0030-angular-template-discovery-is-part-of-m1.md): the Gaps, Locale strings and Which compiler bullets
- Supersedes part of [0037 Symbol mapping: what is a symbol, and the naming rule](0037-symbol-mapping-what-is-a-symbol-and-the-naming-rule.md): template and style files a component links are no longer `not-in-project`

## Context and Problem Statement

**Why:** on the Angular PRs measured, most of the change lived in
templates (DT-002); the decorator names the owner exactly, where a file
name would be a guess. Keeping Angular's rules in one reader keeps the
mapper generic.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `mapHunksToSymbols` attributes a changed template or style
file to the component that links it through `@Component`, from syntax
alone: no type checker, no Angular compiler, and the template text is
never read.

- **Two layers:** `angular-resource-links` is the only Angular-specific
  file. It reads one side's links (owning class, role `template` or
  `styles`, path) and the references it could not link.
  `resource-owners` and `resource-changes` know no framework: they turn
  links into owners and hunks into changes, so another framework only adds
  its own reader to the mapper's list of readers.
- **Linking:** top-level classes in the program's script files (an
  unnamed `export default class` is named `default`, as in the symbol
  index), decorated with a call to `Component` imported from
  `@angular/core` (named, aliased or namespace import). `templateUrl`,
  `styleUrl` and each `styleUrls` element must be a string or
  no-substitution template literal, read through parentheses, `as`,
  `satisfies` and `!`; a repeated property links only its last value, as
  JavaScript reads it. The path is joined to the class file's directory
  with POSIX rules and must be a file inside the repository, found by
  exact case in that side's checkout, and not a script file.
- **Owners and names:** a file one class links is `Class.<template>` or
  `Class.<styles>` (kind `template` or `styles`) in the class's head-side
  file. A file several classes link in one role is its own symbol,
  `<template>` or `<styles>`, in that file; the mapper's `resourceOwners`
  lists the classes that use it (head's, or base's for a removed symbol,
  by head-side path then name). A file linked in both roles has no owner
  and gives a warning.
- **Ownership:** every changed line of a linked file belongs to that
  side's owner (removed lines base's, added lines head's) and is sliced as
  TypeScript hunks are. Added, removed or modified follows which sides
  give the symbol; the signature is empty. When a class links the file on
  both sides but the owner differs (one user becomes several, or several
  become one), the whole edit belongs to head's owner as `modified`, so an
  edit is not split by a change in who else uses the file; a file that
  moves to a class that didn't link it before still splits.
- **Gaps:** a reference that can't be linked is a warning in
  `metadata.warnings` naming the class file (head-side path), class,
  property, value (on one line, cut to 80 characters) and reason,
  labelled with its sides. A spread in the options is a gap, since it can
  set or replace links; the literal properties beside it still link. A
  folder that can't be listed for a reason other than being missing gives
  its error code, not "not found". A linked file renamed to or from a
  script file warns that its lines on the template side are not
  attributed. When the diff
  changes any file that is not a script file, every component in the
  program is read, not only changed ones; when it changes only script
  files, no links are read and no such warning is given, so large
  repos don't pay for reading every class on every run. The file it
  would have linked stays a `not-in-project` hunk.
- **Locale strings:** deferred. Locale files stay `not-in-project` hunks,
  never dropped; a follow-up comes after DT-008.
- **Which compiler:** when template bindings are parsed (DT-004), Angular's
  compiler is bundled with DiffThread, never loaded from the reviewed
  repo's `node_modules`. The package and its CLAUDE.md Stack Reference row
  land with DT-004.

### Consequences

**Known limits:** an inline `template:` or `styles:` stays with the class,
whose printed signature includes its decorator, so an edit there is
`signature-changed`. Template and style changes are never formatting-only,
so a re-indented template reads as a real change. Only `Component`
imported directly from `@angular/core` links: one re-exported through a
local barrel links nothing and warns nothing. A path held in a constant
(`templateUrl: TEMPLATE`), which Angular accepts, warns once per such
component; narrow the warning scope if DT-008 shows noise. A linked file
is looked for in the side's checkout, so two cases can link on one OS and
warn "not found" on another: files whose names differ only by case (a
case-insensitive checkout keeps one of them) and symlinks (checked out as
plain files where git has symlinks off). The checkout alone can't show
either, and git stays out of the stage. Names are compared in Unicode NFC,
so a name stored decomposed (older macOS disks) still links.
