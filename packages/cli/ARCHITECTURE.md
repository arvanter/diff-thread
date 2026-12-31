# Architecture of `diffthread`, the CLI

How the two commands work inside, and why: how they run, print, serve the page and open
the editor, and how all of it is tested. What the commands can do is in [the
guide](../../docs/USAGE.md), and how this package works together with the others in [the
overview](../../docs/ARCHITECTURE.md).

## The two commands

Both commands share the flags of an analysis (`analysis-options.ts`) and how one runs
under signals (`run-analysis.ts`).

`--timings` is timed in the CLI: `analyze()` only reports each stage as it starts
through `onStage`, and the CLI reads the clock (`CliDeps.now`), because core never reads
wall-clock time (see DECISIONS.md, "Stage timings: core reports, the CLI times").

## How the text is made

Formatting lives in its own files: `format-json.ts`, `format-text.ts` (header and
sections), `format-steps.ts` (stories and their steps) and `line-ranges.ts`.

## `diffthread view`, from start to stop

`view-command.ts` goes through these steps:

1. It reads the page into memory, and then builds the review package, naming each long
   stage on stderr. Both run as `analyze` does: a failure gives the same error and exit
   code, and SIGINT or SIGTERM removes the temporary checkouts and ends with 130 or 143.
2. It starts the server, prints the address on stdout and opens it in the default
   browser, unless `--no-open` is given. A browser opener that fails early adds one line
   on stderr, and the server keeps running.
3. From there a signal stops the server and ends with exit code 0. Every other way out
   cleans up the same way.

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

## Written twice: here and in the page

A few display rules and the words of the answers about the editor are written here and
in the page. Which ones, and what compares them, is in [the document of the
page](../web/ARCHITECTURE.md#written-twice-here-and-in-the-cli). Whoever changes one
here changes it there too.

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
- `view-colors.e2e.ts` measures the colors that are drawn, also with forced colors.
- `view-marks.e2e.ts` opens code in a stand-in editor, whose arguments it reads. It runs
  axe with each answer about the editor, except the reasons why a button is off from the
  start.

They run with `pnpm test:e2e` after `pnpm build`, and in CI only on ubuntu (the
`browser` job). Stopping on Windows is covered by the Node tests. See DECISIONS.md,
"Page tools on Node 20".
