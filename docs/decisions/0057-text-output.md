# Text output

- **Status:** Accepted
- **Date:** 2026-12-14 (DT-007b).
- Partly superseded by [0063 Blank lines go with the code they touch](0063-blank-lines-go-with-the-code-they-touch.md): a step's location is its first changed line with code
- Partly superseded by [0082 Text output: a step with no changed line of its own](0082-text-output-a-step-with-no-changed-line-of-its-own.md): a step with no hunks shows its symbol's line
- Partly superseded by [0111 Links are called "referenced by" and "references"](0111-links-are-called-referenced-by-and-references.md): a reference is printed as `references`, and a type usage as `references type`
- Partly superseded by [0120 What the CLI prints can't steer the terminal](0120-what-the-cli-prints-can-t-steer-the-terminal.md): which characters are written out, and how `--json` writes them

## Context and Problem Statement

**Why:** the text is what a reviewer reads first, so it follows the
reading order the stories already have and says where each change is in
one glance, while the JSON stays the full contract.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `diffthread analyze` prints readable text by default and the
Walkthrough JSON with `--json` (layout agreed in DT-007 planning, user
decision 3). A header names the repos, both refs with their commits and
the tsconfig. Then come Stories, Mechanical changes, Test changes,
Unresolved references and Warnings, separated by blank lines, with
Unclassified changes last and only when there are any (a pipeline bug).
A non-empty section is `<Heading> (<count>)` and its lines. An empty one
is the single line `<Heading>: none`, so a reader can tell "nothing" from
"not shown".

- **Steps** are indented two spaces per depth level, starting at two
  spaces for depth 0:
  `<name> (<kind>, <change>) <file>:<line>`. The location is the step's
  first hunk: its first changed head line, or its first base line followed
  by ` in the old code` for removed code or a hunk that only removes lines.
  Lines are numbered with core's `changedLineNumbers`, the rule the
  pipeline uses. A step reached through unchanged code adds
  `, via <name> (<file>:<line>)`. A shared ref is
  `<name>: shown in story <n>`.
- **Mechanical entries** with `hunks` show their changed lines as ranges
  (`line 2`, `lines 1-3, 7`, `old line 4`), and name every story with a
  full step in the same file ("the rest of this file is in story 1").
  The singular `line` for a single line was a readability tweak made
  while reviewing the snapshots.
- **Test entries** are grouped by repo and file, in first-appearance
  order, one line each.
- **Unresolved edges** read `<from> (<file>) calls <hint>: <reason>`,
  with `uses` for a reference and `uses type` for a type usage.
- The formatter sorts nothing but line numbers inside a range list and
  story numbers: the Walkthrough's own order is the reading order.
- ASCII decoration only, `\n` line ends and no escape codes, so the text
  is the same on every OS and terminal, safe to redirect to a file, and
  can be compared byte for byte in snapshots. Control characters that
  come from the reviewed code (a name, a path, an unresolved hint) are
  written as `\n`, `\r`, `\t` or `\xHH`, so a crafted file name cannot
  move the cursor or recolour the terminal. A backslash is not escaped:
  the text is for reading, not for parsing back; `--json` is exact.
- **Known limit:** a linked `.html` template that was renamed and whose
  first hunk only removes lines shows its new path with the old line
  number (`new.html:4 in the old code`). A `DiffHunk` carries only its
  head path, so the old path of a linked file is not in the Walkthrough.
