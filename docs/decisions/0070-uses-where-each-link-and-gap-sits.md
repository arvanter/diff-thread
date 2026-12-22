# Uses: where each link and gap sits

- **Status:** Accepted
- **Date:** 2026-12-20 (DT-021).
- Supersedes part of [0041 Change graph edges: what is repo code, and how a target is classified](0041-change-graph-edges-what-is-repo-code-and-how-a-target-is-classified.md): a dotted name is judged where the whole name sits
- Supersedes part of [0052 Story ordering: entry points, steps and via](0052-story-ordering-entry-points-steps-and-via.md): edge positions are no longer for the run only
- Partly superseded by [0084 Uses in Angular templates](0084-uses-in-angular-templates.md): every edge has an entry, with uses in Angular templates and decorator strings; uses are sorted by file first; `from` is walked on base when head has no use; and story order no longer reads its side as the uses do

## Context and Problem Statement

**Why:** while judging real changes (DT-008) the reviewer had to scan a
step's diff to find the code behind a link, most of all a link through
unchanged code, and couldn't tell when that code sits on an unchanged line;
a gap had the same problem. The uses are a table keyed by edge, not
positions on `Edge`, because several places merge edges by key and
positions there would overwrite each other. Base uses only for an edge
with none on head, so the list doesn't depend on which sides a run
happened to walk.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** the Walkthrough lists, in `edgeUses`, every place in
TypeScript code where each of its edges is made, links and gaps alike
(TD3 of the DS-001 technical design). Schema 0.13.0.

- **A use** is each place the walk of the edge's `from` symbol makes the
  edge, from the start of that node to just past its end: a callee's name
  (the `.name` of a property access, otherwise the whole callee, so
  `(b)()` spans its parentheses and `handlers[name]()` the access; a
  property access with no name, `foo.()` in code that doesn't parse, is a
  whole callee too, so its use is not empty, and never its arguments), a
  type's name (`Repo` in `Repo<Box>`, `ns.Base` in `extends ns.Base<T>`,
  never its type arguments), for a class's link to the constructor it
  inherits its `extends` entry (which names the base it extends, not
  always the class whose constructor it runs), a name used as a value, a
  literal or run-time key, or a name in a pattern. A type with no name, in
  code that doesn't
  parse (`<>`, `x: = 1`), has an empty use, its start equal to its end: it
  marks where the name is missing, and a consumer shows it as a mark on its
  line, since there is nothing to highlight. Widening it to the code around
  it was not taken: `type K = ;` would cover the whole declaration, and
  `<>foo` the use of `foo`. A JSX tag name is a name like any other, so
  `<Card>…</Card>` has two uses, the opening and the closing tag. A use on
  an unchanged line is listed too; the hunks show that its line didn't
  change.
- **Positions** are counted as in "Story ordering: entry points, steps and
  via": 1-based lines at `\n` only, 0-based columns in UTF-16 code units,
  the same for an LF and a CRLF checkout. They are in `from`'s file on the
  use's side: on head `edge.from.filePath`; on base that file's base path.
  For a renamed file that is the `oldFilePath` on the file's `SymbolChange`
  and `MechanicalChange` entries, which all carry it; `from` itself may
  have no change (an unchanged caller in a moved file), so a consumer looks
  the path up by file, not by symbol.
- **Head before base.** An edge lists its uses in `from`'s head code; only
  when it has none there, its uses in base code; with neither, it has no
  entry. Before its head uses are read, `from` is walked on head if it
  exists there and no stage walked it (`graph-positions.ts`), so "none
  there" means its head TypeScript code doesn't make the edge, whatever
  else the run walked. Base uses are the ones the run's base walks
  recorded: `from` is never walked on base only for its uses, since that
  would add base uses to an edge head makes only in a template. Story
  order reads its side the same way.
- **Order.** Uses are unique by start and end, sorted by start, then end,
  line before column. Entries are one per edge, sorted as `ChangeGraph.edges`
  (`compareEdges`), and an entry's `edge` is the edge exactly as listed
  elsewhere in the Walkthrough, so a consumer matches it field by field.
- **No entry, never a guess:** an edge made only by a template binding,
  and a class's link to its template or styles, has no place in TypeScript
  code.
- **Story order** keeps using each `(from, to)` pair's earliest use
  (`callSites`). A type and a heritage entry now end at their name, but
  start where they did, so no position story order reads has moved.
- **Types.** `Side` and `SourcePosition` moved from the pipeline to
  `packages/core/src/types/`, since the Walkthrough now carries them.
- **Dotted names count as plain ones.** Whether a name is a `reference`
  depends on where the whole dotted name sits, so `ns.Base` and
  `inner.Deep` give the links plain `Base` gives: in a heritage entry
  (`extends ns.Base`, `implements ns.Base`) only the entry's `type-usage`,
  never a `reference` as well; after `typeof` a `reference`, as
  `typeof Base` gives. An instantiation expression (`make<string>`) is a
  value, so it is a `reference` too: only a heritage entry's name is not a
  value. This changes edges, not only uses: a dotted heritage name gave an
  extra `reference`, and a dotted `typeof` or a plain instantiation
  expression gave none. No fixture has any of these.

### Consequences

**Known limits:** a modified symbol is walked on head only, so a link its
change deleted has no use unless the symbol it led to was removed too.
Template uses come later (DT-023), so until then an edge that an inline
template also makes (the class is its `from`, and the two merge by key)
lists only its TypeScript uses. When the class's head code doesn't make it
but a base walk of the class found it (a template took over a call the
class made in base code), those are base uses in code head no longer has.
A heritage entry in parentheses (`extends (Base)`) is not a name, so it
gives a `reference` and no `type-usage`.
Each entry repeats its edge in full, so the JSON grows: 48–62% on six of
this repo's merges, about 62% of that growth from the repeated edges. Size
work is DT-020.
