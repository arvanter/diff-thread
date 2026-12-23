# Uses in Angular templates

- **Status:** Accepted
- **Date:** 2026-12-22 (DT-023).
- Supersedes part of [0049 Bundled Angular compiler: 21.2.27, exact pin](0049-bundled-angular-compiler-21-2-27-exact-pin.md): templates are parsed with `preserveWhitespaces: true`
- Supersedes part of [0070 Uses: where each link and gap sits](0070-uses-where-each-link-and-gap-sits.md): every edge has an entry, with uses in Angular templates and decorator strings; uses are sorted by file first; `from` is walked on base when head has no use; and story order no longer reads its side as the uses do

## Context and Problem Statement

**Why:** [0070 Uses: where each link and gap sits](0070-uses-where-each-link-and-gap-sits.md) gave every TypeScript link and gap its places, but an edge
made by a template binding, and a class's link to its own template or
styles, had no entry, so a reviewer of an Angular change still had to scan
the template for the binding behind a link (TD3 of the [DS-001 technical design](../designs/DS-001-web-ui-for-understanding-a-change-technical.md)). A position Angular reports can be wrong: probes on 21.2.27 showed
that an HTML entity earlier in a binding shifts it, and that the parser's
default whitespace handling shifts every `{{ }}` after indentation. A
wrong place shown as exact would mislead the reviewer more than no place.

## Considered Options

**Rejected:** both new fields on every use (`filePath` and `exact` always
present), and a shared file's link back to a class as one whole-file use
(user decision A). A head-side `filePath` on base uses, which leaves a
renamed template's base use with no path a consumer can find (user
decision). Parsing an inline literal's source with Angular's
`escapedString` option, which maps escapes: inline templates and template
files would then be parsed with different options, and entities still
shift positions. For whitespace, a second parse only for places (two
parses that must agree), and keeping the default parse (most `{{ }}` reads
not exact) (user decision). Falling back to the binding's own attribute in
a template file: more precise, but a second rule beside "the whole
template".

## Decision Outcome

**Decision:** every edge listed in the Walkthrough has exactly one
`edgeUses` entry, and edges made in Angular templates get their places
too. Schema 0.14.0.

- **A template use** is where the member's name is written: `save` in
  `save()` and `this.save()`, `name` in `{{ name }}`, `count` in
  `count = 1`, the value of a two-way binding. Each fact of a template
  keeps every place its member is named; two facts of one member (a read
  and a write) make one `reference` edge, whose uses are both facts'
  places, and a shared template's facts give each using class's edge the
  same places.
- **Parsing.** Every template is parsed once with
  `preserveWhitespaces: true`, so `{{ }}` places after indentation or a
  run of spaces keep their positions. Whitespace doesn't change what a
  template binds, so its members, pipes, tags and warnings stay as they
  were. The parser is given the text with `\r\n` and a lone `\r` turned
  into `\n`; each place is mapped back to the text as given (every
  collapsed `\r\n` before it adds one).
- **Confirming a place.** A place is exact only when two checks pass.
  First, a structural rule for entities: in an event, a `[x]` binding or a
  `*` directive (from the directive's name to the end of its start tag),
  a place at or after the binding's first `&` that starts an entity is not
  exact; in `{{ }}`, in a text node or an attribute, only such an `&`
  inside the braces counts, the braces found as Angular's lexer finds them
  (quotes, a `//` comment, a backslash escape). An `&` starts an entity
  when a `#` or an ASCII letter follows it: a probe on 21.2.27 showed that
  only those shift a position, so a plain `&&` or `& ` keeps places exact. A block's parameters and an ICU's parts are not
  entity-decoded, so they need no rule. Second, the text at the place must
  be exactly the member's name. A place that fails either is "the whole
  template".
- **Template files.** Lines are counted at `\n` only from the file's text
  (`line-span.ts`'s text functions, which the `ts.SourceFile` ones are
  built on, so one rule counts both). A use in a template one class links
  carries `filePath`, the file's path on the use's own side: the head path
  for a head use, the base path for a base use. A shared template is named
  in its own file, so its uses carry none. "The whole template" is line 1,
  column 0 to the end of the file, with `exact: false`.
- **Inline templates.** An offset in the literal's value maps to the class
  file one character for one, except a `\r\n` in a backtick literal, which
  is one value character; from the first backslash on, nothing maps, so no
  escape is ever decoded. A place is exact when its end maps and the
  source there is the member's name. Otherwise the use covers the whole
  literal, quotes included, with `exact: false`; several such uses of one
  edge collapse into one. A literal with no closing quote maps nothing.
- **A class's link to its own template or styles** has one use per
  decorator string that names a linked file (`templateUrl`, `styleUrl`,
  each `styleUrls` entry), the string literal quotes included, after
  unwrapping parentheses, `as`, `satisfies` and `!`. The link reader
  records offsets only; lines are counted in the graph, for the edges in
  the output.
- **A shared template or styles file's link back to each class** has no
  place, so its entry has empty `uses`. That is the only edge with no
  use: `edgeUsesOf` throws, as a pipeline bug, for any other edge with no
  use on either side, so a lost use never ships as `uses: []`.
- **Shape.** `EdgeUse.filePath` is present only when the use isn't in
  `edge.from`'s file. `EdgeUse.exact` is present, as `false`, only when the
  use's own place couldn't be confirmed. An entry's uses are on one side
  and in one file, except for a class that links several template files,
  which Angular rejects but DiffThread still reads: every one of them is
  walked, and their uses are listed together. Uses are unique and sorted
  by `filePath` (a use without one first), then `start`, then `end`, then
  an exact use before a not-exact one, so the order never depends on which
  file was walked first. In JSON a use's keys are `side`, `filePath`,
  `start`, `end`, `exact`.
- **Head before base,** as in [0070 Uses: where each link and gap sits](0070-uses-where-each-link-and-gap-sits.md), now with template uses: an edge's head
  uses are its TypeScript and template uses in head code together; only
  when there are none, its TypeScript and template uses in base code.
  Before a side's uses are read, `from` is walked there by both walks when
  it exists there and wasn't walked: on head first, and on base only when
  head has no use. So base uses depend only on the edge and `from`'s base
  code, never on what else the run walked. Without the base walk, a class
  whose static block and inline template both call an inherited member that
  head removes listed its template's base use only when an unrelated change
  made a stage walk the class's template there. [0070 Uses: where each link and gap sits](0070-uses-where-each-link-and-gap-sits.md)
  never walked base for uses, so that an edge head makes only in a template
  would not gain base TypeScript uses; template uses now count on head, so
  that can't happen.
- **Story order** still reads TypeScript uses only (`callSites`), so no
  story or step moves: a template position never feeds it.

### Consequences

**Known limits:** every use after an escape sequence in an inline
template, and every use at or after an entity in the same binding, is not
exact. A subclass's template that uses an inherited member is still not
found ([0050 Angular template edges](0050-angular-template-edges.md)).
