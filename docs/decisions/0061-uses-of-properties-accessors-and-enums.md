# Uses of properties, accessors and enums

- **Status:** Accepted
- **Date:** 2026-12-15 (DT-015).
- Supersedes part of [0041 Change graph edges: what is repo code, and how a target is classified](0041-change-graph-edges-what-is-repo-code-and-how-a-target-is-classified.md): a `reference` also goes to an enum and to a class property or accessor
- Supersedes part of [0050 Angular template edges](0050-angular-template-edges.md): a TypeScript read of a property gives an edge too
- Supersedes part of [0052 Story ordering: entry points, steps and via](0052-story-ordering-entry-points-steps-and-via.md): a member used by literal key is positioned at the key

## Context and Problem Statement

**Why:** a changed property or enum that is only read had no readers, the
signature-change flag could not reach them, and nothing said so: in DT-008,
82 stories in 27 of 130 runs were a single enum with no links. Listing
plain-field reads as gaps would add about 180 to 250 entries to the 2 to 9
listed today on three of this repo's PRs, burying the real ones.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** code that reads or writes a class property, an accessor or an
enum gets a `reference` edge to it. The caller search finds the same uses
from the other end, since the walk still decides.

- **Kind:** `reference`, as for module-level variables and template reads.
  A new `read` kind was rejected: it breaks the JSON contract and splits
  property reads from variable reads.
- **Writes:** a write links exactly as a read does, and the output does not
  tell them apart. Writing to a setter runs its code (user decision 2A,
  2026-12-15).
- **Targets:** a property or accessor only when it is a symbol of its own
  (in its file's symbol index), so members of class expressions and local
  classes are not targets. An enum is a target, its members are not:
  `Color.Red`, `Color['Red']`, `Color[name]` and `Object.values(Color)` all
  name `Color`.
- **Forms:** property access, optional chaining, `#private` names, literal
  keys (`service['limit']`), and object patterns in variables, parameters
  and `for…of`, nested and renamed ones included. A shorthand binding
  (`const { limit } = service`) is looked up on the pattern's type.
- **Unions:** each class member of a union receiver gets an edge, also
  through a type parameter bounded by a union; interface fields among them
  are dropped. When a symbol's own value declaration is not a target (a
  class merged with an interface that declares the field first), its first
  repo declaration that is one is used.
- **Gaps:** a run-time key is an unresolved `reference`, reason
  `dynamic-property-access`, when the receiver, or a part of its union or
  intersection, is an instance of a class declared in repo code, `this`,
  generic instances and type parameters bounded by one included. The hint
  is the access (`service[key]`); a computed key in a pattern uses the
  value the pattern takes apart, or only `[key]` when that is not written
  beside it (a parameter, a nested pattern, a `for…of`); a default value is
  not named.
- **Positions:** a use is positioned at the member's name, its key
  (`'limit'` in `service['limit']`), or its name in a pattern.
- **Not listed, a scoped exception to "Honest about gaps"** (user decision
  1A, 2026-12-15): uses of interface and type-literal fields, array, map and
  record lookups (a class with an index signature, own or inherited, is
  one), run-time keys on mapped types, and `any` values.
- **No call-only reasons:** an abstract property, or one of a
  token-injected class, resolves to its declaration.
- **A callee counts once:** a member that is called, also through
  parentheses or `!`, gives only its `call` edge. Behind an `as` cast it is
  still a value use.

### Consequences

**Known limits:** no edge for a constructor parameter property,
destructuring into existing variables (`({ limit } = service)`; only a
run-time key directly in such a pattern is listed, not one in a nested
pattern or a `for…of`), a constant key (`service[KEY]`, listed as a
run-time key), rest and spread, or a property named only in a type
(`Service['limit']`). A use through a base class links to the base member,
so it is not found for an override, and a use through an interface is not
linked. On an intersection of classes that declare the same member
(`Service & Inner`), only the first declaration, by path and position, is
linked. A call through an unset function property stays unresolved and is
not also a read. Two forms link when the code that uses them is walked, but
the reference search does not propose them, so a changed `limit` does not
find that reader: a literal key behind `?.` on a receiver that may be
undefined (`service?.['limit']`), and a quoted key in a pattern
(`{ 'limit': max }`, `{ ['limit']: max }`).
