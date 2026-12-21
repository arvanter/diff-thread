---
'@diffthread/core': minor
'diffthread': minor
---

A class without a constructor of its own now links to the constructor it inherits, so when a base constructor changes, the code that creates its subclasses is found and flagged. No schema change.

- A class that declares no constructor gets a `call` edge to the nearest constructor up its `extends` chain. `new Y()` still links to `Y`, so the trace runs `new Y()` → `Y` → the constructor. Bases are followed by their type: mixins, parentheses, variables holding a class and unions all work.
- A base whose constructor can't be known (`any`, a broken import, a constructor type, a parameter inside a mixin) is listed as an unresolved edge of the class that extends it. A base from a package or the standard library gives nothing.
- `super(...)` into a base class without a constructor, abstract or not, links to that class instead of reporting an `abstract-member` gap. Through a mixin parameter it is now reported as `callback-parameter`.
- The caller search of a changed constructor finds the subclasses that inherit it, and their `new` and `super(...)` sites one hop further.
- From a changed constructor, only code that creates a subclass or calls `super(...)` into it is flagged `affectedBySignatureChange`; code that only names the subclass in a type or `instanceof` is shown but not flagged.
- A caller that is shown but never searched for its own callers, such as a subclass past the caller cap, gets a `depth-limit` frontier entry.
