# The page imports only core's types

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-028).

## Context and Problem Statement

**Why:** the page needs the types of a review package, core's constants and
small helpers such as `symbolIdToKey`. Core's root entry also exports the
pipeline, which loads ts-morph and Node modules, and neither runs in a
browser (TD8 of the
[DS-001 technical design](../designs/DS-001-web-ui-for-understanding-a-change-technical.md)).

## Considered Options

**Rejected:**

- copying what the page needs: a set of fixed values is declared once, and
  copies drift apart;
- type-only imports from the root entry: they can't bring in a constant or
  a helper;
- a package of its own for the types: one more package to publish, for a
  folder that already depends on nothing.

## Decision Outcome

**Decision:** core has a second entry point, `@diffthread/core/types`, for
everything in `packages/core/src/types/`, which imports nothing from
outside that folder. The page imports core through it only.

- **Lint** reports any other import of core in `packages/web/src`, by
  package name or by path, `import()` and `import()` types included, and
  any `import()` of something other than a plain string.
- **A test bundles** the whole entry point with Vite, and fails when a file
  from outside that folder is in the bundle.
- `@diffthread/core` is a dev dependency of `packages/web`: Vite puts what
  the page uses in the bundle, and the page's `dependencies` are the
  packages its license list is checked against
  ([0066 The page ships inside the CLI package](0066-the-page-ships-inside-the-cli-package.md)).

### Consequences

**Known limits:** a file in `packages/core/src/types/` can't use Node,
ts-morph or core's own `util/`.
