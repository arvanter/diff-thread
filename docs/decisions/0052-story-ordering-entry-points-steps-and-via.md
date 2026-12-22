# Story ordering: entry points, steps and via

- **Status:** Accepted
- **Date:** 2026-12-13 (DT-005).
- Partly superseded by [0061 Uses of properties, accessors and enums](0061-uses-of-properties-accessors-and-enums.md): a member used by literal key is positioned at the key
- Partly superseded by [0070 Uses: where each link and gap sits](0070-uses-where-each-link-and-gap-sits.md): edge positions are no longer for the run only

## Context and Problem Statement

**Why:** the reviewer reads a story the way the code runs: callees in the
order the caller calls them. Lines alone can't order two calls on one
line, and a chain such as `http.get(url).pipe(...)` would put every call
at the chain's start. Base positions sort after head ones because they
come from code the change removed.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** resolves the ordering half of ROADMAP open question 2.

- **Links.** Every resolved edge links, whatever its kind (`call`,
  `reference`, `type-usage`; user decision 2B). A link from changed S to
  changed T is a resolved edge path from S to T whose inner symbols are
  all unchanged, found in `graph.edges` and `context.edges`; unresolved
  edges link nothing. One helper, `story-links`, computes the links in
  each stage that uses them, and both `findEntryPoints` and `orderStories` use it, so what
  reaches what can never differ between them. Of several paths, the one
  with the fewest unchanged symbols wins; then paths are compared hop by
  hop, each hop as (call position, target key), the result of a
  breadth-first search where the first arrival wins.
- **Entry points** are the changed symbols no other changed symbol links
  to, one per unreached cycle (see "Story ordering: cycles").
- **Positions.** `buildChangeGraph` returns, for the run only and never in
  the Walkthrough, each changed symbol's declaration position and each
  resolved `(from, to)` pair's earliest position in TypeScript code (user
  decision 1A). A position is the 1-based line counted as git counts lines
  (`\n` only) and the 0-based column in UTF-16 code units from that line's
  start, which are the same for an LF and a CRLF checkout; character
  offsets are not. A call, `new` or tagged template is positioned at its
  callee's name (the `.name` of a property access), so each call in a
  chain keeps its own place; types, heritage entries and identifiers at
  the node. The call position is looked up in the caller's head code,
  then its base code (a changed caller's call to a removed symbol exists
  only there).
- **Symbol order** (entry points, own-story symbols, children without a
  position): repo id, repo-relative path, declaration line, declaration
  column, qualified name, strings by code point. The declaration is on
  head, on base for a symbol only in base; a template or styles symbol
  linked by one class takes its class's position, a shared one, a
  `<module>` symbol and an unlocated change line 1, column 0.
- **Children order** (reading order): a step's links are compared by their
  hop positions, hop by hop: positions in head code first, then positions
  only in base code, then no position (template bindings and class ↔
  template links); a link whose hops are the start of another's comes
  first, so a direct link sorts before a via link through the same call;
  then the target in symbol order.
- **Steps.** A depth-first walk from each story's start, in children
  order. `depth` is 0 for the start and one more per level (user decision
  4A); the list order and the depths give the tree. `via` lists the
  unchanged symbols of the link's path, in order from the parent, and is
  absent on a direct link and at the start. A full step's `incoming` is
  every resolved edge of `graph.edges` into the symbol and its `outgoing`
  every edge from it, unresolved ones included, in `graph.edges` order. A
  symbol with two changes (a removed and an added change under one
  `SymbolId`) is two consecutive full steps, in `changes` order.

### Consequences

**Known limits:** template bindings and class ↔ template links have no
position, so they follow positioned children in declaration order, not
in template order.
