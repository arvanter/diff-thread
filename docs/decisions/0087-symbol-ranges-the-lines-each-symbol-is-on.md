# Symbol ranges: the lines each symbol is on

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-028).

## Context and Problem Statement

**Why:** the web UI opens a symbol's file, before and after, and brings the
symbol's own lines into view. The Walkthrough gives the lines a change
touches and, since
[0070 Uses: where each link and gap sits](0070-uses-where-each-link-and-gap-sits.md),
where each link is made, but not where a symbol starts and ends. For an
unchanged symbol it has the first line only.

## Considered Options

**Rejected:**

- fields on `Step` and on `ContextSymbol`: a symbol with a removed and an
  added change has two steps, and a reader would look in two places for one
  answer;
- one range per side: overloads, a get/set pair, a merged interface and a
  file's loose code are each written in several places, and one range over
  all of them takes in other symbols;
- columns as well as lines: the page brings whole lines into view, and
  `edgeUses` has the exact place of each link;
- working the lines out in the page: it would need a parser there and a
  second copy of the rule for what belongs to a symbol.

## Decision Outcome

**Decision:** `Walkthrough.symbolRanges` has one entry for each changed
symbol and each symbol of `context`, sorted by `symbolIdToKey`, with every
run of lines its code is on: the side, the file's path on that side, and
the first and last line. `buildChangeGraph` works them out. Schema 0.16.0.

- **A declared symbol** is on the lines of the spans the mapper gives
  changed lines to
  ([0037 Symbol mapping: what is a symbol, and the naming rule](0037-symbol-mapping-what-is-a-symbol-and-the-naming-rule.md)),
  doc comments included, so its changed lines with code are inside its
  ranges. A class's lines include its members', and `<module>` is on the
  lines of the file's loose code.
- **A `<template>` or `<styles>` symbol** is on every line of each linked
  file it stands for. A base file also counts for its head version's
  symbol, under another name, when both are the same symbol by the rule
  that keeps an edit of a linked file one change: the same kind, with at
  least one class in common.
- **Paths** are the file's own on that side, so a renamed file has its old
  path on base. A linked file goes by its stored name, also when the link
  writes another Unicode form of it, so its lines, its text and its changes
  are found on every OS.
- **Runs** that overlap or touch are merged. They are sorted by side, path
  and first line. Lines are 1-based and end at `\n` only, like every other
  position in the Walkthrough.
- **A side without a range** doesn't have the symbol, or has it in a file
  outside the project. A symbol without code on either side is a pipeline
  bug, and `buildChangeGraph` throws.

### Consequences

**Known limits:**

- The JSON grew by 2 to 17% on this repository's past merges, 11% at the
  median.
- An entry's list is empty when no line is known: for a `<module>` symbol
  whose file has no loose code, such as a JavaScript file of `@typedef`s,
  and for a linked file that can't be read, which `metadata.warnings` then
  names.
- Ranges are whole lines, so two symbols declared on one line are both on
  it.
- A disk that itself decomposes names (HFS+, on macOS before 10.13) gives a
  linked file with an accent in its name a name the diff doesn't have, so
  an edit in it isn't tied to its class there.
