# Opening the browser

- **Status:** Accepted
- **Date:** 2026-12-20 (DT-024).
- Partly superseded by [0090 `diffthread view` analyses, then serves one review package](0090-diffthread-view-analyses-then-serves-one-review-package.md): the exit code of a signal during the analysis

## Context and Problem Statement

**Why:** over SSH, or on a machine with no browser, the printed address is
still usable; a note about an opener that ended long after the page opened
would only confuse.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `diffthread view` prints the address on stdout first, then
opens it with the `open` package (MIT) rather than code of our own per
system; `--no-open` only prints it. On macOS and Linux `open` returns once
the opener has started, so the command also watches the opener until it
ends and counts a non-zero exit or a kill as a failure; on Windows the opener
has already ended by then, so its exit code is read at once. The command
never waits on the opener, and a running opener never delays the exit.

- **When the browser can't be opened, the command keeps running** (user
  decision, 2026-12-20), and one line on stderr says so.
- **A late result is ignored** (user decision, 2026-12-20): once stopping
  has begun, and after the first 10 seconds. On Linux the opener can live
  as long as the browser it started. The time comes from `CliDeps.now`.
- **Exit code.** Ctrl-C (or SIGTERM) ends `view` with exit code 0, since
  that is how it is closed. `analyze` keeps 130 and 143.
