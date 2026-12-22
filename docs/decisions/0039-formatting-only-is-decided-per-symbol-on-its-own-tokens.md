# Formatting-only is decided per symbol on its own tokens

- **Status:** Accepted
- **Date:** 2026-12-06 (DT-003b).
- Partly superseded by [0073 Formatting-only: equal own tokens are no longer enough](0073-formatting-only-equal-own-tokens-are-no-longer-enough.md): equal own tokens are no longer enough

## Context and Problem Statement

**Why:** DT-006 buckets formatting-only changes as mechanical; deciding
per symbol keeps a real change in the same hunk visible, and reading
tokens from the tree means template literals, regexes and JSX text keep
their full text.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** a symbol is formatting-only when its own tokens are equal on
both sides: the leaf tokens of the parsed tree inside its spans, minus
nested symbols' spans, interleaved with its comments (each comment's
whitespace runs collapsed to one space). Only whitespace and line breaks
between tokens may differ; quote style, semicolons, trailing commas and
comment text are real changes, and so is whitespace inside a template
literal or JSX text. Whitespace-only JSX text between elements is
indentation, not a token. `\r\n` reads as `\n` inside tokens and comments,
so CRLF and LF versions of the same content classify identically. A symbol
goes to `formattingOnly` only if every symbol whose span touches one of its
changed lines also has equal own tokens, so a shared line
(`}  export function g() {`) or a one-line class can't hide a real change.
Nothing in a file is formatting-only when the symbols present on both
sides appear in a different source order, because moving a statement past
a declaration, or swapping two class fields, changes what runs while every
symbol's own tokens stay equal. Each token also records the kind of its
parent node, so a line break that moves an inserted semicolon (`return`
with its value on the next line, `a++` becoming `a` then `++b`) is a real
change: reformatting never changes the parse tree, and this does. Tokens
come from the parsed tree, never a regex over diff lines.
