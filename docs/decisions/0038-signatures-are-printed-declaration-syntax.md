# Signatures are printed declaration syntax

- **Status:** Accepted
- **Date:** 2026-12-06 (DT-003b).

## Context and Problem Statement

**Why:** TypeScript 5.9 prints a union's members in checker-creation order,
which flips after a body-only change (shown by the `union-order` fixture),
so comparing checker types would report false signature changes.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** a symbol's signature is its declaration printed by
TypeScript's printer (comments removed, LF line breaks) with the body or
initializer removed, its declarations joined in source order; never a
checker-printed type. This finalises the M1 epic's proposed default
"Signature comparison". Functions, methods, constructors and accessors keep
modifiers, decorators, type parameters, parameters as written (default
values included) and the written return type; a variable or property keeps
its keyword or modifiers, name, `?`/`!` and type annotation, and an arrow or
function-expression initializer keeps its head; a class keeps its
modifiers, decorators, name, type parameters, heritage clauses and index
signatures (members are their own symbols); interfaces, type aliases and
enums are printed whole; `<module>` is empty. Before printing, object
literals, array literals and blocks are laid out one fixed way (always
multi-line, no trailing comma), because the printer otherwise keeps their
source line breaks and a re-wrapped decorator such as `@Component({…})`
would read as a signature change. Destructuring patterns in parameters
lose a trailing comma the same way, so a re-wrapped `({ a, b }: P)` is not
a signature change.

### Consequences

**Known limits:** a change of an inferred (unannotated) return type is not a
signature change; reordering a union as written is one. Every declaration
is printed from the parsed tree, never copied from source text, so quote
style is not compared (strings print with double quotes) and line breaks
inside a template literal read as `\n`, as JavaScript reads them.
