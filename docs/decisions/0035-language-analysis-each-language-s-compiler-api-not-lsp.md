# Language analysis: each language's compiler API, not LSP

- **Status:** Accepted
- **Date:** 2026-12-05.

## Context and Problem Statement

**Why:** LSP answers one cursor-sized question at a time from a separate
process whose results depend on what it has indexed so far, which makes
deterministic output hard to guarantee. When it can't resolve a
reference it returns nothing, where the analysis must record an
unresolved edge with a reason. Quality also varies by server, so a
shared protocol would not save the per-language work. The compiler APIs
see the whole program for base and head at once. The LSP advantage of
matching the analysed repo's own language version can be had by loading
a compiler that matches the repo's version (see "Bundled TypeScript: 5.9
through ts-morph 27"), never the repo's installed one.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** each language is analysed in-process through its own
compiler API: ts-morph for TypeScript, Roslyn for C# (see "C# analyser:
Roslyn from static project files"). DiffThread does not drive language
servers over the Language Server Protocol (LSP) for analysis. A future
language with no usable compiler API may be reconsidered for LSP, and
its call hierarchy requests, in a spike then.
