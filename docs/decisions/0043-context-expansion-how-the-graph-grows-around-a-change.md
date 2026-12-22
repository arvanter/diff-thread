# Context expansion: how the graph grows around a change

- **Status:** Accepted
- **Date:** 2026-12-11 (DT-004b).
- Partly superseded by [0050 Angular template edges](0050-angular-template-edges.md): the line of a template or styles symbol
- Partly superseded by [0077 Context expansion: a setter-only accessor can get `depth-limit`](0077-context-expansion-a-setter-only-accessor-can-get-depth-limit.md): a setter-only accessor is searched, so it can get `depth-limit`
- Partly superseded by [0078 Context expansion: an unsearched caller on the incoming side gets `depth-limit`](0078-context-expansion-an-unsearched-caller-on-the-incoming-side-gets-depth-limit.md): the frontier also gives `depth-limit` to an unsearched symbol loaded on the incoming side
- Supersedes part of [0011 Context graph depth: asymmetric, bounded, frontier-marked](0011-context-graph-depth-asymmetric-bounded-frontier-marked.md): level 1 is admitted in full even past the total cap, and only symbols cut by a limit are frontier
- Supersedes part of [0028 Context depth: incoming depth 2, frontier symbols carry their location](0028-context-depth-incoming-depth-2-frontier-symbols-carry-their-location.md): the total cap applies from the second hop only, which symbols are frontier, and the location is `FrontierEntry.line`

## Context and Problem Statement

**Why:** levels and key order make the caps cut the same symbols on every
run, whatever order the checker or the file system returns things in.
Pure chains and expanding kinds keep the context about what the change
calls and what calls it, not everything that shares a type with it.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `buildChangeGraph` loads unchanged context breadth-first from
the changed symbols, level by level: level 1 (outgoing and incoming
together), then 2, then 3. Outgoing hops walk a symbol's declaration as
"Change graph edges" describes; incoming hops search for callers (see
"Caller search: the reference search proposes, the walk decides").

- **Pure chains.** An out-chain follows only outgoing edges and an
  in-chain only incoming ones. A symbol reached in one direction expands
  only in that direction; reached both ways, it has both distances
  (`outgoingDistance`, `incomingDistance`: the level at which the
  expansion first loaded it in that direction) and expands both ways. A
  distance is how the symbol was loaded, not its shortest path in the
  final graph: a caller cut by the caller cap but loaded another way keeps
  its edge to the changed symbol without an incoming distance of 1. Changed symbols reached through context
  are not context and are not seeded again; the edges through the context
  symbol are kept (A → B → C).
- **Kinds.** Outgoing hops expand through `call` and `reference` edges; a
  `type-usage` target is loaded at that hop but not expanded. Incoming hop
  1 takes callers of every kind (so the users of a changed type are
  found); only a caller reached by `call` or `reference` is searched for
  its own callers. Whether a symbol expands in a direction is decided from
  all its arrivals at the level where it first arrives in that direction,
  never by arrival order.
- **Order.** Within a level, new symbols are admitted in `symbolIdToKey`
  order, by code point, so the caps cut the same symbols on every run.
- **Caller cap.** Per searched symbol, on its unchanged callers only
  (changed callers are always kept): callers are distinct enclosing
  symbols, and the first `CALLER_CAP` by key are loaded. A caller cut by
  the cap but loaded another way (an out-chain symbol that also calls it)
  keeps its edge. `hiddenCallers` counts the callers past the cap
  that end up with no edge (a caller within the cap that the total cap
  dropped is not counted: the symbol gets `total-cap` for it instead), and the symbol gets a `caller-cap` frontier entry when that
  count is above 0. A removed and an added change with the same `SymbolId`
  are searched on both sides as one unit: their callers merge by key, with
  one cap and one frontier entry.
- **Total cap.** Counts context symbols. Level 1 is always admitted in
  full, even past the cap, so a changed symbol never loses a direct edge;
  from level 2, once the count reaches `TOTAL_CAP`, new symbols are not
  admitted, no edge to them is emitted, and each symbol that proposed one
  gets a `total-cap` frontier entry. Once level 1 alone has reached the
  cap, the incoming level-1 symbols that would expand are not searched and
  get `total-cap`, since every caller found would be dropped.
- **Depth limit.** An outgoing level-3 symbol that would expand is walked:
  if it has a resolved target that is neither changed nor loaded, it gets
  `depth-limit`. An incoming level-2 symbol that would expand gets
  `depth-limit` without a search (a search only to decide would cost one
  per symbol), unless it can't be searched (`<module>`, setter-only
  accessors), since it would have no callers to show.
- **Frontier.** "Every symbol whose neighbours weren't loaded" means the
  symbols cut by a limit: the three reasons above, on changed and context
  symbols alike. Symbols left unexpanded by the kind rules (`type-usage`
  targets, level-1 callers reached only by `type-usage`) are not frontier:
  their neighbours are out of scope by rule, not cut.
- **Edges emitted.** An outgoing edge from a walked symbol (changed, or a
  context symbol on an out-chain, levels 0–3) to a changed or loaded
  symbol, and an incoming edge from a caller that is changed or loaded to
  the searched symbol. Nothing else, so the result depends only on the
  loaded set, never on processing order. `ChangeGraph.edges` holds the
  edges with a changed end; `context.edges` those with two unchanged ends.
- **Line.** A context or frontier symbol's `line` is the 1-based line of
  its earliest declaration (`getStart`: leading comments skipped,
  decorators included), on head, or base for a symbol only in base,
  counted as git counts lines (`\n` only). `<module>` is line 1.
- **Sort orders.** `context.symbols` and `context.frontier` by
  `symbolIdToKey`, by code point; a frontier entry's `reasons` by code
  point; edges as in "Change graph edges".
- **Abort.** The expansion yields to the event loop before every walk and
  search, and between the candidate walks of one search, and checks the
  signal each time and once more when it ends.
