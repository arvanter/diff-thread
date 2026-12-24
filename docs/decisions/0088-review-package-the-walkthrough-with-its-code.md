# Review package: the Walkthrough with its code

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-028).

## Context and Problem Statement

**Why:** the web UI shows code before and after, with the code around it,
and opens the files a review sets aside, such as tests and lockfiles. The
Walkthrough holds only the changed lines of the stories and of some
mechanical entries, and the checkouts it was read from are gone when
`analyze()` returns. TD2 of the
[DS-001 technical design](../designs/DS-001-web-ui-for-understanding-a-change-technical.md)
chose a package beside the Walkthrough.

## Considered Options

**Rejected:**

- file text in the Walkthrough: `analyze --json` would carry a copy of
  every file it names, for every reader;
- reading files when the page asks for them: the checkouts would have to
  outlive the analysis, and the local server would need a way to reach
  files, which
  [0065 Local server for `diffthread view`](0065-local-server-for-diffthread-view.md)
  rules out;
- a new `VcsAdapter` call for file text: the checkouts are already on disk,
  and core needs only their two folders;
- set-aside files picked by their mechanical reason: some changed lines
  have no entry at all (known limits, below);
- a version for the package: one `diffthread` run makes it and shows it,
  and it is never saved.

## Decision Outcome

**Decision:** `buildReviewPackage()` takes the options of `analyze()`, runs
the same stages and then `collectCode`, while the checkouts still exist,
and returns `{ walkthrough, sources, setAside }`. Its Walkthrough is the one
`analyze()` gives, which holds no file text. Both lists are sorted, hold no
absolute path, and are the same bytes on every run.

- **`sources`** has the file of every symbol in `symbolRanges`
  ([0087 Symbol ranges: the lines each symbol is on](0087-symbol-ranges-the-lines-each-symbol-is-on.md))
  and every file its ranges name, each once, with the whole text on each
  side where the file exists and its path on that side. The diff says which
  sides those are, and a renamed file pairs its old and new path. A file
  with a symbol's lines that is not in its checkout is a pipeline bug, and
  `collectCode` throws.
- **`setAside`** follows from the finished Walkthrough and the diff, not
  from a list of reasons. A changed file is in it when at least one of its
  changed lines is in no story step and no mechanical entry; when it has no
  changed lines and no mechanical entry with `hunks` names it, as after a
  pure rename; or when it is binary. It holds the file's whole diff, so it
  can repeat lines a story shows. A pure rename has both paths and no
  hunks: there is nothing to open.
- **Left out.** A file whose content can't be shown is still listed, with
  the first reason that holds, and the run goes on:
  1. `binary`: for a source, a NUL among its first 8,000 bytes, git's own
     rule; for a set-aside file, what the diff says;
  2. `too-large`: more than `MAX_CONTENT_BYTES` (1,000,000) for one file on
     one side, or for the diff of one set-aside file;
  3. `not-utf-8`: its text would show replacement characters where the
     code has others. A set-aside file is checked whole, on each side it is
     on, so one such byte far from the change leaves its diff out.
- **Text** is as the checkout gives it: as committed, line endings
  included, unless the commit's own `.gitattributes` changes it (`eol`,
  `ident`, `working-tree-encoding`). A byte-order mark is dropped, as
  ts-morph does for TypeScript files. The analysis now drops it from a
  template file as well, so every position in the Walkthrough is a position
  in the package's text.
- **`findFacts`** stays the last stage that makes the Walkthrough
  ([0086 Review facts: what each one means](0086-review-facts-what-each-one-means.md)):
  `collectCode` reads the finished one and changes nothing in it.

### Consequences

**Known limits:**

- The largest package on this repository's past merges is 1.4 MB, 150 KB
  compressed: 318 symbols in 43 files. Each file has a limit, the whole
  package has none.
- `setAside` can hold a file the Walkthrough never mentions: an edited
  template or styles file whose class is in a test, generated or config
  file, or was only moved, goes with that class's file
  ([0054 Mechanical and test buckets](0054-mechanical-and-test-buckets.md)),
  whose entry has no hunks.
- A changed file with no listed symbol, whose changed lines are all in
  mechanical entries, is in neither list: its hunks are in the Walkthrough,
  and the code around them is nowhere.
- A file that can't be read stops the run, with its path and side. A linked
  file that has no ranges for that reason
  ([0087 Symbol ranges: the lines each symbol is on](0087-symbol-ranges-the-lines-each-symbol-is-on.md))
  is not looked for, so it is not in `sources`.
- What is left out can still be named by the Walkthrough: a source's
  symbols keep their lines in `symbolRanges`, and a file's changed lines
  stay in the hunks of its steps and entries, with replacement characters
  where they are not UTF-8.
- One file deleted and another renamed to its path stops
  `buildReviewPackage()`, since `sources` pairs a path's two sides. Git
  never reports a change that way; an adapter for another VCS might.
- A checkout has a `.git` file of its own, with the path of the reviewer's
  repository in it. A component that links it (`templateUrl: '../.git'`)
  gets that text into `sources`. The package stays on the reviewer's
  machine.
