# Step type info: annotations as written

- **Status:** Accepted
- **Date:** 2026-12-10 (DT-004a).

## Context and Problem Statement

**Why:** the reader of a step wants the types as the author wrote them;
checker-printed types flip with unrelated edits (see "Signatures are
printed declaration syntax").

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `Step.inputTypes`, `outputTypes` and `hasChangedTypes` stay
in the Walkthrough, as the DT-004 ticket says; the data-model diagram's
earlier plan to replace them with `changedTypes: SymbolId[]` is dropped.
"Type names" are the declaration's own annotations printed as declaration
syntax (the printer of "Signatures are printed declaration syntax"), never
a checker-printed type, so `Promise<Point>` is one entry; each entry is on
one line, whitespace runs collapsed (`{ name: string; size: number; }`). `inputTypes` are
the annotated parameters in order, skipping `this` and unannotated ones,
without `?` or `...`; `outputTypes` is the return annotation, or a property's
or variable's type annotation (plus an arrow or function initializer's own
annotations). Overloads contribute their signatures in source order, not
the implementation; lists from several signatures are de-duplicated,
keeping the first. A get/set pair gives the getter's return and the
setter's parameter; a class gives its constructor parameters, including
parameter properties, and no output. `hasChangedTypes` is true when any
type reference in those annotations, nested type arguments included,
resolves to a symbol in `changes` (formatting-only changes don't count); a
removed symbol's types resolve on base. `buildChangeGraph` returns one
entry per change for DT-005 to copy into its `Step`.

### Consequences

**Known limits:** an unannotated parameter or an inferred return type gives
no entry.
