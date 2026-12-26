# Change graph edges: what is repo code, and how a target is classified

- **Status:** Accepted
- **Date:** 2026-12-10 (DT-004a).
- Partly superseded by [0075 `super(...)` calls the base class's constructor](0075-super-calls-the-base-class-s-constructor.md): `super(...)` is a `call` to the base class's constructor
- Partly superseded by [0050 Angular template edges](0050-angular-template-edges.md): a class's walk also gives edges to its own template and styles symbols and from its inline template's bindings
- Partly superseded by [0055 Test files are outside the graph](0055-test-files-are-outside-the-graph.md): a test file is external too
- Partly superseded by [0061 Uses of properties, accessors and enums](0061-uses-of-properties-accessors-and-enums.md): a `reference` also goes to an enum and to a class property or accessor
- Partly superseded by [0076 Change graph edges: a class without a constructor calls the one it inherits](0076-change-graph-edges-a-class-without-a-constructor-calls-the-one-it-inherits.md): a class that declares no constructor also gets a `call` edge to the nearest constructor up its chain
- Partly superseded by [0070 Uses: where each link and gap sits](0070-uses-where-each-link-and-gap-sits.md): a dotted name is judged where the whole name sits
- Partly superseded by [0099 React's state setters are external](0099-react-s-state-setters-are-external.md): a call to the setter of React's `useState` gives no edge, though it goes through a local variable

## Context and Problem Statement

**Why:** the epic decided interface, abstract and token-injected calls are
unresolved and package calls are excluded; checking imports first means a
broken import is never misreported as a missing symbol, and checking
external before members keeps lib methods out of `unresolvedEdges`. The
loader already resolves modules through the checkout-aware host, so the
checker's "this import doesn't resolve" always matches the loader's.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `buildChangeGraph` walks each changed symbol's declaration on
head (base for a removed symbol) and gives it outgoing edges: calls, `new`
and tagged templates are `call` (`new X()` targets `X.constructor` when the
class declares one, else `X`); type references and heritage-clause entries
(`extends`, `implements`) are `type-usage`; an identifier used as a value is
a `reference`, only when it resolves to a function, method, class or
module-level variable (so `a.x` on an interface and `this.logger`, a
constructor parameter property, give none). Parameters, locals and type
parameters are never targets, and an edge to the symbol itself (including
direct recursion) is dropped. A class is walked only through its decorators,
heritage clauses, type parameters and `static {}` blocks, since its members are their own
symbols; `<module>` through its loose statements, skipping any nested
indexed declaration, and through every node on a line it owns because the
line is shared by several declarations (`export const A = 1, B = f();`),
nested declarations included, so a call on such a line is never lost. Calling a
function, arrow or class written in place (`(async () => {...})()`,
`new (class {})()`) gives no edge: its body is walked as part of the
symbol. A heritage entry that is not a name (`extends mixin(Base, X)`)
gives no `type-usage` edge; the call inside it gets its own.

- **External: no edge at all.** A target declared in a default lib file,
  under `node_modules`, or in any file outside the side's checkout gives no
  edge, resolved or unresolved: a package call is the package's concern, not
  a gap in the review. Any other file is **repo code**, even one outside the
  tsconfig's program files (reached through an import), and gets a resolved
  edge named by the symbol mapping rule. A target walked on base is given its
  head path when its file was renamed; a deleted file keeps its base path.
- **Merged declarations: repo first.** A target symbol with a value
  declaration uses it. Otherwise, if any of its declarations is repo code,
  the target is the first of those by repo-relative path, then position;
  so a repo augmentation of a package or lib type (`NodeJS.ProcessEnv`,
  `Window`) links to the repo's declaration. Only when none is repo code is
  it external. Never chosen by absolute path, which differs between the
  temp worktree, the user's checkout and the lib folder on each machine.
- **Union receivers: every member.** A call on a value whose type is a
  union (`shape.draw()` with `shape: Circle | Square`), where the method has
  no single declaration, gets one edge per repo declaration it may run
  (`Circle.draw` and `Square.draw`), each classified on its own (an
  interface member among them is unresolved). Picking one would be a guess.
  A receiver that is one type or `undefined` (`maybe?.draw()`) has one
  declaration and one edge.
- **Classification order**, first match wins:
  1. an import whose module specifier resolves to no file is
     `unresolved-import` (relative, bare or `paths` alias); one that resolves
     into a package whose named re-export chain (`export { x } from`), followed
     one alias hop at a time, reaches a module that doesn't resolve is
     `dependency-import-unresolved`. This also covers a package re-exporting a
     linked workspace package outside `node_modules`. "Resolves to no file"
     is the loader's own answer, not the checker's: an untyped JavaScript
     package (no `.d.ts`, no `@types`) resolves to its `.js` file, which
     the checker gives no symbol, and a call into it is external, no edge;
  2. element access with a non-literal key is `dynamic-property-access`;
  3. an `any`-typed callee (including an import typed by a catch-all
     `declare module '*'`) is `any-typed`, unless the call chain starts at
     an external declaration (`lib.doThing()` with `lib` a package's `any`
     export, `JSON.parse(text).foo()`): that `any` is the package's, so no
     edge; no symbol or no declaration is `no-symbol`;
  4. external, as above: no edge. This comes before the member checks
     because lib methods such as `Array.map` are interface members;
  5. a call through a parameter is `callback-parameter`, or
     `injection-token` when the parameter is a constructor parameter
     decorated with `@Inject(token)`. A call through a local variable or
     destructured local (`const handler = map.get(k); handler()`,
     `for (const cb of listeners) cb()`) is `local-variable`, unless the
     local is a function or arrow written in place, whose body is already
     part of the walked symbol. A call through a class property declared
     with a function type and no initializer (`onChange!: (v: T) => void`,
     set from outside) is `callback-property`;
  6. an interface or type-literal member is `interface-member`; an abstract
     member is `abstract-member`;
  7. a call on a token-injected constructor parameter (`this.audit.write()`)
     is `injection-token`, and so is a call on a property initialised with
     `inject(token)` whose argument is not a class (`inject(MyService)`
     resolves to `MyService` as usual);
  8. otherwise a resolved edge to the repo symbol.
- **Hints:** `toHint` is the target's source text with call arguments
  collapsed and whitespace runs collapsed to one space
  (`this.logger.log(...)`), so a CRLF checkout gives the same text.
- **Order:** edges are de-duplicated (resolved by `from`, `to` and kind;
  unresolved by `from`, hint, kind and reason) and sorted by `from`, then
  resolved before unresolved, then `to` or hint, then kind, then reason, by
  code point.

### Consequences

**Known limits:** `export *` from a module that doesn't resolve can't be
followed, so a name imported through it is `no-symbol`, not
`dependency-import-unresolved`. The `@Inject` and `inject()` checks are
syntactic: any decorator call named `Inject` (bare or `ns.Inject`) with an
argument, which also matches NestJS, and any call named `inject`; a renamed
import (`import { Inject as I }`) is not recognised.
