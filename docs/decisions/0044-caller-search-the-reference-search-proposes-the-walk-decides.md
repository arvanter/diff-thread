# Caller search: the reference search proposes, the walk decides

- **Status:** Accepted
- **Date:** 2026-12-11 (DT-004b).
- Partly superseded by [0050 Angular template edges](0050-angular-template-edges.md): template and styles symbols are searched, and templates give callers
- Partly superseded by [0055 Test files are outside the graph](0055-test-files-are-outside-the-graph.md): a reference in a test file is never a candidate
- Partly superseded by [0079 Caller search: setter-only accessors are searched](0079-caller-search-setter-only-accessors-are-searched.md): reading or writing a property or accessor, or using an enum, gives an edge, and setter-only accessors are searched
- Partly superseded by [0069 Inherited constructors: the class links to the constructor it runs](0069-inherited-constructors-the-class-links-to-the-constructor-it-runs.md): the last known limit: the search of a constructor also proposes the classes that inherit it

## Context and Problem Statement

**Why:** a probe on TypeScript 5.9 showed `findReferences` files every use
in an importing file under that file's import alias, and uses through a
base class or interface under that member's group, so filtering groups by
their definition drops nearly every caller in another file. Letting the
walk decide means an edge is classified by one code path whichever end
finds it: `new X()` → `X.constructor`, union receivers, interface members
(which stay unresolved edges from the caller's side, never resolved
incoming edges), and the reference-target rules all behave the same.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** a symbol's callers come from the language service's
`findReferences`, run on the side the symbol is walked on (base for a
removed symbol, head otherwise). The service is created lazily, on the
first search on a side, from the side's own Project, so it shares the
checkout module resolution and the parsed files. Every reference in every
returned group is a candidate, except those in external files (as in
"Change graph edges"), inside import or export declarations, or in
`export default name` / `export = name`. A candidate is mapped to a node in
the side's own program by file name and position, then to its enclosing
symbol by the symbol mapping rule; checkers are never compared. Each
candidate is then walked as a changed symbol would be, and it is a caller
only if that walk gives a resolved edge to the searched symbol, with that
edge's kind.

- **Search positions:** the declaration's name (a computed name's
  expression); a constructor at its `constructor` keyword, which finds
  `new X()` and `super(...)`; an unnamed default export at its `default`
  keyword; `export =` at its `export` keyword. For a symbol with several
  declarations, the first in source order.
- **Not searched:** `<module>` (nothing calls it), template and style
  symbols, and setter-only accessors. Every class property and getter is
  searched, whatever its initialiser, since calling one gives a `call`
  edge (`onSave = debounce(...)`, `save = this.save.bind(this)`, a getter
  that returns a function); a plain data property costs a search that finds
  no caller.
- **Identity:** a caller found in base that also exists in head is the
  head symbol (head path, head line), and its own searches and walks run
  on head. Each side remembers where it located a symbol, so a symbol
  found on base under its head path (a renamed file) is found again there.
  A removed symbol's callers are found on base, so a changed caller's
  edge to it is its base-side edge, even when head no longer calls it.
- **Candidate order:** candidates are walked in `symbolIdToKey` order, not
  in the order `findReferences` returns them, so the checker answers the
  same queries in the same order on every run.
- **One base symbol per head key:** a symbol found on base is cached
  under its head-path key, which relies on a renamed file's new path never
  also existing in base. That holds while the diff is made without
  rewrite-breaking (git's `-B`); turning that on first needs this lookup
  made independent of processing order.

### Consequences

**Known limits:** reading a class property, an accessor or an enum member
gives no edge, so only code that calls a property or getter is found as
its caller, and the signature-change flag can't reach code that only
reads a changed property. A type used in a class's
index signature maps to the class, whose walk skips index signatures, so
it gives no incoming edge. `new Y()` for a subclass `Y` that declares no
constructor links to `Y`, not to the base constructor, so a constructor
search finds `super(...)` calls but not those sites.
