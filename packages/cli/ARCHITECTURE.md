# Architecture of `diffthread`, the CLI

How the two commands work inside, and why: how they run, print, serve the page and open
the editor, and how all of it is tested. What the commands can do is in [the
guide](../../docs/USAGE.md), and how this package works together with the others in [the
overview](../../docs/ARCHITECTURE.md).

## The two commands

Both commands share the flags of an analysis (`analysis-options.ts`) and how one runs
under signals (`run-analysis.ts`).

**What to open** is worked out before the analysis, inside the same signal handling
(`find-comparison.ts`): the word goes to the adapter's `findRevisions`, which reads it.
With `--base` and no word the command goes straight to `analyze()`.

**The project** is chosen by core, which calls back when there are several
(`pick-project.ts`):

- **In the list, Ctrl-C is a key and not a signal,** because the terminal is in raw
  mode. It and Esc go the way a received SIGINT goes. Sending oneself a SIGINT would end
  the process on Windows without its cleanup.
- **However the list ends,** the terminal is back to normal and stdin is paused.
  Otherwise the process never ends.
- **A printed command has to be safe to paste** (`printed-command.ts`), because a path
  comes from code that may not be trusted. A path with a character that a shell could
  act on is shown, but without a command.

What was chosen goes to stderr, so that stdout has only the result or the address. See
DECISIONS.md, "What a word, a number or nothing opens" and "The project is chosen from
the changed files".

`--timings` is timed in the CLI: `analyze()` only reports each stage as it starts
through `onStage`, and the CLI reads the clock (`CliDeps.now`), because core never reads
wall-clock time (see DECISIONS.md, "Stage timings: core reports, the CLI times").

## How the text is made

Formatting lives in its own files: `format-json.ts`, `format-text.ts` (header and
sections), `format-steps.ts` (stories and their steps) and `line-ranges.ts`.

## `diffthread view`, from start to stop

`view-command.ts` goes through these steps:

```mermaid
flowchart TD
    page["Read the page into memory"] --> find["Find what to compare"]
    find --> build["Build the review package"]
    build -.->|"several projects"| ask["Ask for the project"]
    ask -.-> build
    build --> server["Start the server"]
    server --> address["Print the address"]
    address --> choice{"Open a browser?"}
    choice -->|yes| browser["Open the browser"]
    choice -->|"--no-open"| serve["Serve the page"]
    browser --> serve
    browser -->|"it doesn't open"| note["Say so on stderr"]
    note --> serve
    serve -->|"Ctrl-C or SIGTERM"| stop["Stop the server"]
    stop --> done(["Exit code 0"])
    find -->|failure| failed
    build -->|failure| failed(["Exit code 1"])
    find -->|"Ctrl-C or SIGTERM"| stopped(["Exit code 130 or 143"])
    build -->|"Ctrl-C or SIGTERM"| stopped
```

- Reading the page can end in the same two ways as building the package. It comes first,
  so an installation without its page fails before the analysis.
- The package is built as `analyze` runs: a failure gives the same error, and the
  temporary checkouts are removed first. A second signal exits at once, without waiting
  for that.
- A server that can't start ends with exit code 1. A signal that comes after the analysis
  and before the address is printed ends with 0, without an address.
- The line about the browser comes only when its opener fails early.

See DECISIONS.md, "`diffthread view` analyses, then serves one review package" and
"Opening the browser".

## What the server answers

The server (`view-server.ts`) trusts only its own page. Every request is checked before
its path or method is read: where it was sent to, which page it comes from, and the key
in the address. The address, the key, the headers of each answer and what is refused are
in DECISIONS.md, "Local server for `diffthread view`".

What is answered:

- **The files of the page,** as they were read at start, with `review-package.json`,
  this run's package, added to them. A name is looked up exactly in that list, so no
  request can read another file.
- **`GET editor`** says for each file of the package whether the copy on disk is the
  same, differs, is missing or leads outside the repository.
- **`POST editor/{number}/{line}`** opens one, by its number in the package. It is the
  only POST that is answered, and only with the page's own `Origin`.

## Opening the editor

The editor is started by a small Node process of its own (`editor-process.ts`), so that
its output, and on macOS and Linux Ctrl-C, stay apart from the command's. That process
gets a `PATH` that leads to no program in the reviewed repository, and says back how it
went. The adapter says which folder is the top of the repository, and `remember-root.ts`
keeps it for the command: no answer and no file of the page holds it. See DECISIONS.md,
"Reviewed marks and opening the editor".

## Testing

### The fixtures, end to end

`test/fixture-walkthroughs.test.ts` is the end-to-end test: for every fixture it runs
the real `analyze()` once and `buildReviewPackage()` twice with the real git adapter,
formats the Walkthroughs exactly as the CLI does, and compares them with the fixture's
`walkthrough.json` and `walkthrough.txt`.

It also checks that every changed line of the diff is in exactly one story step or
entry, and that every use and every fact agrees with the rest of the Walkthrough. It
judges that from the output, the diff and the fixture's `base/` and `head/` folders, and
not from what core knows inside. The review package, and what the page makes of it, are
judged the same way.

The test runs against the built core package, so build before updating the snapshots
(`pnpm build`, then `pnpm test -- -u`). It imports core's `build-fixture-repo.ts` by
relative path, so `tsconfig.test.json` sets `rootDir` to the repo root.

### The server and the command

The server, the `view` command and the built page are tested in Node against real
sockets, and `built-page.test.ts` reads the real `dist/page`, so it too needs a build
first.

### The browser tests

The browser tests are Playwright files in `test/e2e/`. Their shared setup
(`global-setup.ts`) packs `diffthread`, `@diffthread/core` and `@diffthread/vcs-git`
once and installs them with npm in a temporary folder. Each file then builds fixtures as
repositories, runs `diffthread view --no-open` in them and opens the page in Chromium.

They test what only a browser can show: that every text fits its place, that nothing
covers another thing or moves without a reason, that what has the focus is in sight, and
that the page works by keyboard alone and with forced colors. They run axe on the states
of the page in light and dark. Each file has one part of the page, and these work in a
way of their own:

- `view-page.e2e.ts` opens the `hostile-text` fixture with every other address blocked,
  and checks that nothing of it ran. It also checks what is in the packages, and ends
  the process with SIGINT, after which the repository must be as it was.
- `view-code.e2e.ts` makes up most of its changes itself, and answers with them in place
  of the server.
- `view-sizes.e2e.ts` holds the drawn map to the sizes that the page counted with.
- `view-moving.e2e.ts` reads where everything is in every picture of a movement, for which
  it holds the clock of the page. The other files wait until nothing moves
  (`nextFrames`), so a new test that opens a box or slides the map does that too.
- `view-colors.e2e.ts` measures the colors that are drawn, also with forced colors.
- `view-marks.e2e.ts` opens code in a stand-in editor, whose arguments it reads. It runs
  axe with each answer about the editor, except the reasons why a button is off from the
  start.

They run with `pnpm test:e2e` after `pnpm build`, and in CI only on ubuntu (the
`browser` job). Stopping on Windows is covered by the Node tests. See DECISIONS.md,
"Page tools on Node 20".
