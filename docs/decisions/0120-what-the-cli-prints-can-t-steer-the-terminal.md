# What the CLI prints can't steer the terminal

- **Status:** Accepted
- **Date:** 2026-12-31 (DT-025).
- Supersedes part of [0057 Text output](0057-text-output.md): which characters are written out, and how `--json` writes them

## Context and Problem Statement

**Why:** a name or a path from the reviewed code can hold characters that a terminal
acts on. A control character can move the cursor or recolour the terminal, and one that
changes the direction of the text makes a name read as another one. One that starts a
line can look like a message of its own. The text output wrote out control characters,
but not the others, and the errors, the warnings and `--json` had gaps of their own.

## Considered Options

**Rejected:**

- every error on one line, with its line breaks written out too: an error that is a
  list, such as the projects to pick from, can't be read that way;
- everything that the page writes out ([0091 How the page shows reviewed
  text](0091-how-the-page-shows-reviewed-text.md)): which characters those are depends on
  the version of Unicode, so the same change could give another text on another version
  of Node.

## Decision Outcome

**Decision:** the text output and DiffThread's own errors, warnings and notes on stderr
write out two fixed sets of characters: control characters as `\n`, `\r`, `\t` or `\xHH`,
and the twelve that change the direction of the text and the two that start a line
(U+2028 and U+2029) as `\u{…}`, as the page does.

- **Line breaks on stderr:** those of an error stay. A warning of the analysis and the
  reason why a browser could not be opened stay on one line.
- **`--json`** writes none of them raw: each is a JSON escape, such as `\n` or `\u009b`.
  It reads back as the same text, so the contract is as it was.
- **The CLI does the escaping.** The messages of core and vcs-git are left as they are.

### Consequences

**Known limits:** a name that holds a line break can start a line of its own in an
error, and so look like a second message. Code that builds an error over several lines
has to escape the names in it first. Other characters that can't be seen, such as a
zero-width space, are printed as they are. A message about a wrong option comes from
commander as it is: it repeats only what the user typed.
