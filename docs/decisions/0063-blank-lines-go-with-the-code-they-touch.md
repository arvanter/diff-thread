# Blank lines go with the code they touch

- **Status:** Accepted
- **Date:** 2026-12-17 (DT-022).
- Partly superseded by [0064 Symbols with no changed line of their own](0064-symbols-with-no-changed-line-of-their-own.md): the known limit on a symbol whose only changed lines were blank
- Supersedes part of [0037 Symbol mapping: what is a symbol, and the naming rule](0037-symbol-mapping-what-is-a-symbol-and-the-naming-rule.md): a changed blank line no longer starts a slice of its own
- Supersedes part of [0057 Text output](0057-text-output.md): a step's location is its first changed line with code

## Context and Problem Statement

**Why:** in DT-008's runs over merged PRs, 1287 of 11360 pieces of diff
(about 1 in 9), in 39 of 130 runs, were blank lines with nothing around
them, and a reviewer can't tell where they are. Most were
`outside-declarations` entries (210 of 240 on three of this repo's PRs).
On 23 of this repo's merged PRs the rules leave no such piece, in steps or
entries, and remove one step, a class whose own changes were only blank
lines; no other step is added, removed or moved.

## Considered Options

**Rejected:** copying nearby changed lines into the blank line's piece,
which shows a changed line twice; taking the shared unchanged line away
from its neighbour, which needs an order between pieces so that they don't
take each other's lines.

## Decision Outcome

**Decision:** when a hunk is sliced by owner, a changed blank line (nothing
but whitespace after its marker, `\r` included, so CRLF slices as LF does)
is not shown in a piece of its own. `hunk-slices` applies three rules, so
the script mapper and the template and style mapper both get them:

1. **Join.** Within a run of lines changed the same way (all added or all
   removed; an unchanged line ends the run), a group of blank lines with
   one owner takes the owner of the group directly above it if that group
   has code, else of the one directly below on the same terms. Only the
   group directly beside counts and "has code" is read from the text, so
   joins never chain and the order of processing does not matter. A group
   holding any code never moves, so a blank line beside an import, a
   comment, a class header or a closing brace of its own owner stays.
2. **Nearest code.** A piece that still holds no line of code, unchanged
   lines it was given included, also shows the unchanged lines directly
   above it, up to and including the first with code; if a changed line or
   the start of the hunk comes first, the lines below in the same way. The
   neighbouring piece keeps that line: an unchanged line can appear in two
   pieces, a changed line never does (`DiffHunk`'s doc comment says so).
   The search never crosses a changed line, so a piece stays one run of
   lines and its numbering stays right.
3. **Changed code beside it.** When neither search reaches unchanged code,
   the blank group takes the owner of the changed group directly above it,
   of either kind, else directly below (user decision B, 2026-12-17), if
   that group will be shown with code: it has code, or it is a blank group
   that rule 2 shows with unchanged code. Rule 3 runs after rule 1 is done,
   on the groups as rule 1 left them, so a blank neighbour that joined code
   counts as that code. A group rule 3 moves is never one it moves another
   to, so its joins never chain either.

Rules 1 and 3 run before the hunk is checked for a single owner, so a hunk
left with one owner is kept exactly as the diff gave it, context included.

- **Edge of added or removed code:** a blank line there goes with that
  code, even with unchanged code on its other side (user decision A,
  2026-12-16). A class whose own changed lines were only such blank lines
  is no longer a changed symbol, and a file's `outside-declarations` entry
  made only of them disappears.
- **Tie-break:** above before below, in all three rules. A piece then
  usually starts with code, and git's indent heuristic usually leaves the
  blank line at the end of an added block.
- **Step location** in the text output: searching the step's hunks in
  order, the first added line with code (never for a `removed` change),
  else the first removed line with code, followed by ` in the old code`;
  the file is that hunk's. With no changed line of code at all, the first
  changed line of the first hunk, as before. Lines are still numbered with
  `changedLineNumbers`.
- `isFormattingOnly` is unchanged: spans start and end on code or
  comments, so a symbol whose span holds a moved blank line also touches
  the changed line it joined.
- **Walkthrough JSON:** `SCHEMA_VERSION` stays, as no type changes and a
  piece is still a correctly numbered `DiffHunk`. What a consumer can newly
  see: an unchanged line in two pieces of one diff hunk (rule 2), and a
  piece holding a blank line changed the other way from its symbol's change
  (rule 3).

### Consequences

**Known limits:** a hunk with no line of code at all, changed or
unchanged, is sliced as before. So is a blank group whose neighbours are
only other blank groups that rule 3 moves (added and removed blank lines
alternating, with three or more owners and no unchanged code in reach).
Through rule 3 a `removed` symbol's hunks
can hold an added blank line, and an `added` symbol's a removed one; which
it is comes from the symbol's presence on each side, never from its lines.
A symbol whose signature or own code changed but whose only changed lines
were blank is no longer named: its change shows under the symbol its blank
lines joined (DT-013 reports symbols with no changed line of their own).
So is the old component's `template` or `styles` symbol when a linked file
moves to another component and every line it removes is blank: rule 3 can
give those lines to the new component's added code.
