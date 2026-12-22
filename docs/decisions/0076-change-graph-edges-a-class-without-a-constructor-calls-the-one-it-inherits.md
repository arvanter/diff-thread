# Change graph edges: a class without a constructor calls the one it inherits

- **Status:** Accepted
- **Date:** 2026-12-20 (DT-016).
- Supersedes part of [0041 Change graph edges: what is repo code, and how a target is classified](0041-change-graph-edges-what-is-repo-code-and-how-a-target-is-classified.md): a class that declares no constructor also gets a `call` edge to the nearest constructor up its chain

## Context and Problem Statement

Not recorded.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** a class that declares no constructor also gets a
`call` edge, at its `extends` entry, to the nearest constructor declared up
its chain, so `new (class extends X {})()` now gives that edge from the
symbol holding it; `super(...)` follows its base's type (a mixin, a
variable, parentheses), links to a base class without a constructor with
no `abstract-member` gap, and through a parameter is `callback-parameter`;
see "Inherited constructors: the class links to the constructor it runs" (DT-016, 2026-12-20).
