# Inherited constructors: the class links to the constructor it runs

- **Status:** Accepted
- **Date:** 2026-12-20 (DT-016).
- Supersedes part of [0044 Caller search: the reference search proposes, the walk decides](0044-caller-search-the-reference-search-proposes-the-walk-decides.md): the last known limit: the search of a constructor also proposes the classes that inherit it
- Supersedes part of [0075 `super(...)` calls the base class's constructor](0075-super-calls-the-base-class-s-constructor.md): `super(...)` follows its base's type

## Context and Problem Statement

**Why:** when a base constructor changed, the `new` sites of its
subclasses were neither found nor flagged, and nothing in the output said
so. TypeScript's reference search from a constructor returns `new` sites
but not `extends` clauses, and `super(...)` only when the class name is
the direct `extends` expression, so the subclasses are searched for
separately. On a prototype, with 400 subclasses in 800 files, a changed
base constructor took 0.71 s (0.34 s without the subclass search).

## Considered Options

**Rejected:** linking `new Y()` straight to the inherited constructor. A
new subclass thrown in a changed function then splits into a story of its
own, and a subclass that switches parent loses its `new` sites.

## Decision Outcome

**Decision:** a class that declares no constructor runs the one it
inherits, so the class itself gets a `call` edge to it, positioned at its
`extends` entry, with the hint `extends <base>` (`extends mixin(...)`).
`new Y()` keeps its edge to `Y`, so a trace runs `new Y()` → `Y` → the
constructor (user decision, 2026-12-19).

- **Nearest declared constructor.** Each class without one links straight
  to the nearest constructor declared up its chain, not to the class above
  it, so `new Z()` two levels down stays within the two incoming hops. The
  `type-usage` edge `Z` → `Y` still shows the chain. With no constructor
  anywhere above it, a class gets no such edge.
- **Following the base by its type.** Each `extends` expression is
  followed by its type, which covers names, aliases, namespaces, variables,
  parentheses, generics and mixins with one rule. When the type names a
  class, that class's own constructor is taken, else its base is followed
  the same way; when it names none, the declarations of the type's
  construct signatures are taken, without repeats, in signature order. A
  union base is followed member by member, so it links to every class in
  it. A class already visited ends the climb, so a cycle, a class that
  extends itself and `extends null` end with no edge.
- **Gaps,** with existing reasons, decided in this order: the type gives a
  constructor declaration → linked (also for a mixin parameter typed
  `typeof X`); the base is a function's parameter (a class inside a mixin)
  → `callback-parameter`, wherever the parameter's constraint is declared;
  a construct signature or constructor type in repo code →
  `interface-member`; `any` → nothing when the expression starts with a
  name from a package (`extends wrap(Local)`), else the broken-import gap
  inside it when there is one, else `any-typed` (a package name elsewhere
  in it, as in `extends makeBase(helper)`, does not hide the gap). A
  constructor in a package or the standard library gives no edge and no
  gap (`extends Error`). The class's own `extends` expression gets no
  second gap when an import inside it is broken, whatever its shape
  (`extends Missing`, `extends mixin(Missing)`), or when its first name is
  not declared at all (`extends Undeclared`), since the walk already lists
  that import or name. A gap belongs to the class, so it is listed only
  when that class changed ("Gaps in unchanged context are not reported").
- **`super(...)`** applies the same rule one level up: into a class it
  links to that class's constructor, else to the class, abstract or not,
  with no `abstract-member` gap; through a mixin to the constructor the
  type gives; through a parameter it is `callback-parameter`, where it gave
  no edge before.
- **Finding the subclasses.** The caller search of a constructor (from its
  class), of a class without one, and of a variable whose type can be
  constructed also follows every use of the class's name inside an
  `extends` clause, anywhere in the expression (`extends (X)`,
  `extends mixin(X)`), and inside the initialiser of a variable or a
  default export whose type can be constructed (`const Mixed = mixin(X)`,
  `const Held = X`), and inside the type of a parameter or variable written
  `typeof X` (`function mixin(Base: typeof X)`, `const B: typeof X = pick()`),
  then searches that class's or name's own uses the same way. A function
  found through its parameter is proposed and not followed further. Only
  a search from a constructor follows classes more than one level down:
  from a class without one, or a variable, a class further down links to
  the nearest constructor, never to the class searched. A type argument
  (`extends Repo<User>`) is not a use of the class. A
  class without a constructor is proposed as a candidate; a
  class with one has that constructor proposed, and the path stops. A
  class expression held in a variable, named or not and directly or inside
  a call (`const E = wrap(class extends X {})`), is searched by the
  variable's name, an unnamed default export by its `default` keyword. The walk still decides who is a caller, so
  proposing too many is safe and there is no second linking rule.
  Candidates keep their `symbolIdToKey` order, each reference search runs
  once per side, and the expansion yields between searches, so an abort
  stays prompt with many subclasses.
- **Affected flag and frontier:** two rules change, recorded on "Affected
  by a signature change" (user decision 1A) and "Context expansion"
  (user decision 2A).
- **Caps** are not re-measured: only constructor searches gain callers.
  Subclasses compete with direct `new X()` sites for the `CALLER_CAP`
  slots, in key order, and the rest are counted in `hiddenCallers`, as
  before.

### Consequences

**Known limits:** from the constructor's side, a base reached only through
other code (an object's property, destructuring, a function that returns
the class without taking it, a parameter's default value as in
`(B = X) => class extends B {}`) is not found, though the class links to
the constructor. A mixin's own constructor is not linked, only the one its
type gives. `new (One)(1)` is linked but not found from the constructor,
as before. The subclass takes one of the two incoming hops, so code that
calls the `new Y()` sites is past the limit; the frontier says so
(`depth-limit`). When a class without a constructor switches parent, its
own subclasses (`Z extends Y`) reach it only through `type-usage`, so
they are shown but not searched, and their `new Z()` sites are neither
found nor marked on the frontier.
