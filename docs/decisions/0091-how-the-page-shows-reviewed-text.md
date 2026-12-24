# How the page shows reviewed text

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-029).
- Partly superseded by [0093 The code panel](0093-the-code-panel.md): in code shown as lines, unusual spaces are written out too, a carriage return only in a file whose lines end in two ways, and what is written out looks different from the code

## Context and Problem Statement

**Why:** whoever wrote the change chose its names, paths, refs and strings.
React shows markup in them as text, but not every character shows: one that
changes the text's direction (U+202E) makes a name read as another one, and
a zero-width space makes two different names look the same
([Trojan Source](https://trojansource.codes)).

## Considered Options

**Rejected:**

- removing such characters: the page would show a name that isn't in the
  code;
- one symbol for all of them: the reader couldn't tell which it was;
- escaping where each text is shown: one forgotten place is enough.

## Decision Outcome

**Decision:** every name, path, ref, message and text of a gap from the
reviewed change goes through `visible()`: on the page inside the
`SourceText` component, in a label or attribute directly.

- **Written out as `\u{…}`:** control and format characters, halves of a
  character pair, private and unassigned characters, line and paragraph
  separators, and every other character Unicode lists as ignorable. A line
  break, a carriage return and a tab are `\n`, `\r` and `\t`.
- **Code shown as lines keeps its tabs and line ends.** The page shows none
  yet; when it does, every other character above is written out there too.
- **Kept apart from its surroundings:** `SourceText` is a `<bdi>` element
  with a left-to-right base direction, so a name in a right-to-left script
  doesn't reorder the text around it.
- **Names of code without a name:** `<module>`, `<template>` and `<styles>`
  are shown in words, such as "template of Card". No other part of a name
  is changed.
- **Tests:** `hostile-text.test.tsx` puts such text in every field of a
  package and reads every text and attribute of every section. The browser
  test opens the `hostile-text` fixture, whose names hold HTML, and checks
  that nothing of it ran.

### Consequences

**Known limits:** letters that only look alike, such as the Cyrillic and
the Latin "a", are not marked. A string that spells out `\u{202e}` looks
the same as an escaped character. Which characters are unassigned depends
on the browser's version of Unicode, so an emoji that is newer than the
browser is written out as `\u{…}`.
