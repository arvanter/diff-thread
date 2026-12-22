# Worktree dependencies come from the user's checkout

- **Status:** Accepted
- **Date:** 2026-12-02 (DT-002).
- Partly superseded by [0032 Package resolution: worktree first, inside the checkout root, mode per import](0032-package-resolution-worktree-first-inside-the-checkout-root-mode-per-import.md): a `paths` alias can fall back to installed packages

## Context and Problem Statement

**Why:** a fresh worktree resolves no packages at all (76–1,498
unresolved-import errors on the two repos measured); this rule removes
every one and gives
the same files and errors as loading the checkout itself (DT-002, Q3).

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** in both worktrees, a bare package import resolves from the
matching path in the user's checkout, using TypeScript's own resolver and
the project's compiler options, with `typeRoots` remapped to the checkout.
Relative imports and `paths` aliases resolve inside the worktree only. A
resolution that lands in the checkout outside `node_modules` (for example a
workspace package linked into it) is a gap, never analysed, because it is
code from another commit. Known limitation: base is checked against the
checkout's installed package versions, so a PR that changes a dependency
can show a false signature change or hide one. The checkout's installed
packages are therefore an input, like repo identity: the same commits
_and_ the same installed packages give the same output. The checkout path
reaches core through the adapter's `ResolvedRevisions`, so the VCS
boundary holds.
