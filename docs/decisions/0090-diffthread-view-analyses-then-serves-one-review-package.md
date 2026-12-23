# `diffthread view` analyses, then serves one review package

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-029).
- Supersedes part of [0065 Local server for `diffthread view`](0065-local-server-for-diffthread-view.md): the names that get an answer
- Supersedes part of [0068 Opening the browser](0068-opening-the-browser.md): the exit code of a signal during the analysis
- Partly superseded by [0095 Reviewed marks and opening the editor](0095-reviewed-marks-and-opening-the-editor.md): what the reviewer's own copies of the files are gets an answer too

## Context and Problem Statement

**Why:** the page needs the result of an analysis that takes seconds and
can fail, and later stories add actions to it, such as opening a file in
the editor.

## Considered Options

**Rejected:**

- serving the page first and showing the progress there: a failed analysis
  would leave an open page and a command that didn't fail;
- putting the package inside the HTML: the content security policy allows
  nothing inline, and it would be one more place where reviewed text has to
  be escaped;
- a spinner: it needs a terminal, and says no more than a line of text;
- opening a saved package: it is not in this version (TD12 of the
  [DS-001 technical design](../designs/DS-001-web-ui-for-understanding-a-change-technical.md)).

## Decision Outcome

**Decision:** `diffthread view --base <ref>` runs the analysis with the
flags of `analyze`, and serves its page only when that has worked. The
page loads the review package once, as `review-package.json`, through one
interface, `ReviewHost`.

- **One definition for both commands:** of the four flags, and of how an
  analysis runs under signals. `--timings` and `--json` stay with
  `analyze`.
- **What gets an answer:** the page's files read at start, and the package
  of this run, held in memory. The package has the same checks and headers
  as every file. A page file of that name stops the command.
- **The page's files are read before the analysis,** so a broken
  installation fails at once.
- **Exit code:** SIGINT or SIGTERM during the analysis ends with 130 or
  143, as for `analyze`, once the temporary checkouts are gone. Once the
  page is served it ends with 0.
- **Progress:** one line on stderr as each of the four long stages starts.
  Stdout holds only the address.
- **Two failure messages on the page:** nothing answers, so the command
  has probably stopped; or the page can't show the answer, which is a bug
  in DiffThread. A mistake while the page draws counts as the second.

### Consequences

**Known limits:** the page shows the commits the analysis ran on; a later
commit needs a new run. The whole package is loaded at once: between 0.6
and 2.2 MB for the changes measured so far.
