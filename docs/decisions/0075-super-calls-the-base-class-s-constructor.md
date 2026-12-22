# `super(...)` calls the base class's constructor

- **Status:** Accepted
- **Date:** 2026-12-11 (DT-004b).
- Partly superseded by [0069 Inherited constructors: the class links to the constructor it runs](0069-inherited-constructors-the-class-links-to-the-constructor-it-runs.md): `super(...)` follows its base's type
- Supersedes part of [0041 Change graph edges: what is repo code, and how a target is classified](0041-change-graph-edges-what-is-repo-code-and-how-a-target-is-classified.md): `super(...)` is a `call` to the base class's constructor

## Context and Problem Statement

Not recorded.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `super(...)` is a `call` to the base class's
constructor when it declares one, else to the base class, as `new` is, so
a changed constructor's subclass callers are found from both ends (DT-004b,
2026-12-11).
