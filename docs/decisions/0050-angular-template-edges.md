# Angular template edges

- **Status:** Accepted
- **Date:** 2026-12-12 (DT-004c).
- Partly superseded by [0061 Uses of properties, accessors and enums](0061-uses-of-properties-accessors-and-enums.md): a TypeScript read of a property gives an edge too
- Supersedes part of [0041 Change graph edges: what is repo code, and how a target is classified](0041-change-graph-edges-what-is-repo-code-and-how-a-target-is-classified.md): a class's walk also gives edges to its own template and styles symbols and from its inline template's bindings
- Supersedes part of [0043 Context expansion: how the graph grows around a change](0043-context-expansion-how-the-graph-grows-around-a-change.md): the line of a template or styles symbol
- Supersedes part of [0044 Caller search: the reference search proposes, the walk decides](0044-caller-search-the-reference-search-proposes-the-walk-decides.md): template and styles symbols are searched, and templates give callers

## Context and Problem Statement

**Why:** a changed `save()` with no caller, and a changed template with
no outgoing edges, hid what an Angular PR was about (DT-002). Reusing
`call` and `reference` (user decision 7A) keeps the edge contract small;
the template symbol as `from` already shows where an edge came from.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `buildChangeGraph` turns component template bindings into
edges. `angular-template-bindings` (Angular-specific) parses a template
into facts: a member of the component named through the implicit or
`this` receiver, and whether it is called, read or written. Template
locals (`let` variables, `#refs`, control-flow aliases, `@let`) are told
apart by the compiler's own binder; arrow-function parameters and
Angular's built-ins (`$any`, `$event`) are never members. Expressions are
read in interpolations, property, attribute and event bindings,
structural directives, `@if`, `@for`, `@switch` and `@defer` conditions,
`@let` values and ICU expressions. `template-edges` knows no framework:
it turns facts into edges with the existing kinds.

- **Kinds:** a call is `call`; a read, a write and a two-way binding
  (`[(x)]`, one fact) are `reference`. Unlike a TypeScript read of a
  property, which gives no edge, a template read does: reading members is
  most of what a template does.
- **Resolution:** each fact is looked up on the instance type of every
  class that uses the template, on the side the template is walked (head;
  base for a removed template, with base's classes under base paths; when
  the owner differs between sides, head's users). An inherited member
  resolves to the class that declares it. The rules of "Change graph
  edges" apply: a member in a package or lib gives no edge, a read or
  write of a parameter property gives none (it is not a symbol of its
  own), and a call to a parameter property, an abstract member, an
  interface member or a callback property is unresolved with the reason
  the same call in code gets. A member no using class has is unresolved,
  reason `template-member`, hint `Class: save(...)`, `Class: name` or
  `Class: name = ...`; a shared template's hint names the class with its
  file, `path#Class: save(...)`, so its gaps name each class even when
  two classes share a name.
- **Inline templates:** an inline `template:` string is parsed the same
  way, with the class as `from` (it has no template symbol); a value that
  is not a string literal is a warning. It is read on every walk of the
  class, so a class's walk and the search for its members' callers agree.
- **Resource-use links:** a class's walk gives a `reference` edge to each
  template and styles symbol it alone links (the class owns them); a
  shared template or styles symbol's walk gives one to each class using
  it (the file is used by each class). Both follow who owns the symbol,
  for DT-005's entry points.
- **Callers:** a template or styles symbol linked by one class is
  searched, and its caller is that class. A class member's callers also
  come from its own class's linked templates and inline template, parsed
  on the same side; no other template is read, so there is no scan of
  every template. A class's callers include the shared files that list
  it. As in "Caller search", a candidate is a caller only if its walk
  gives an edge to the searched symbol.
- **Location:** a template or styles symbol linked by one class is placed
  at its class's line in the class file; a shared one at line 1 of the
  shared file.
- **Warnings:** only for templates that changed, and inline templates of
  classes that changed: a template that could not be read or parsed (one
  warning naming the file; no facts from it), and one warning listing the
  pipes and custom elements (tags with a `-`, except `ng-container`) it
  uses, which M1 doesn't link (user decision 2A, 2026-12-10). Each is
  labelled with the side the template was walked on. An unchanged
  template in the context gives no warning and no unresolved edge (see
  "Gaps in unchanged context are not reported").

### Consequences

**Known limits:** a template of a subclass that uses an inherited member
is not found as that member's caller, since only the member's own
class's templates are read. Host bindings (`host:` and
`@HostListener`) are not read, so a member used only there has no
caller. An unchanged template that the bundled compiler cannot parse
yields no facts and no warning, so it is not found as a caller of a
changed member: the repo's own build rejects a template with a real
syntax error, which leaves only a template its older compiler reads
differently (0 of 125 in the DT-002 re-run). Several style files
linked by one class share its one `Class.<styles>` symbol; the first by
path stands for them. Pipes and child component tags are not linked:
that needs Angular module and import analysis. Line endings are
normalised to `\n` before parsing, so a CRLF checkout gives the same
facts.
