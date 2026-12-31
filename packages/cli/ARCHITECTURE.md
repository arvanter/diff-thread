# Architecture of `diffthread`, the CLI

## The two commands

Both commands share the
flags of an analysis (`analysis-options.ts`) and how one runs under signals
(`run-analysis.ts`).

`--timings` is timed in the CLI: `analyze()` only
reports each stage as it starts through `onStage`, and the CLI reads the
clock (`CliDeps.now`), because core never reads wall-clock time (see
DECISIONS.md, "Stage timings: core reports, the CLI times").

## How the text is made

Formatting lives in its own files: `format-json.ts`, `format-text.ts`
(header and sections), `format-steps.ts` (stories and their steps) and
`line-ranges.ts`.

## `diffthread view`, from start to stop

`diffthread view` (`view-command.ts`) reads the page into memory
(`page-files.ts`), then builds the review package, naming each long stage
on stderr (`progress.ts`). Both run as `analyze` does: a failure gives the
same error and exit code, and SIGINT or SIGTERM removes the temporary
checkouts and ends with 130 or 143. Then it starts the server
(`view-server.ts`), prints the address on stdout and opens it in the
default browser (`open-browser.ts`, through the `open` package), unless
`--no-open` is given. From there a signal stops the server, removes the
listeners and ends with exit code 0; every other way out cleans up the
same way. A browser opener that fails early adds one line on stderr and
the server keeps running. `cli-deps.ts` holds `CliDeps`, the signal names
and the `SignalHost`, which both commands use.

See DECISIONS.md, "Local server
for `diffthread view`", "The page ships inside the CLI package", "Page
tools on Node 20", "Opening the browser", "`diffthread view` analyses,
then serves one review package" and "Reviewed marks and opening the
editor".

## What the server answers

The server trusts only its own page:

- It listens on `127.0.0.1`, on a port the system picks, and its address
  is `http://127.0.0.1:{port}/{key}/`, built from what the running server
  reports. The key is 32 random bytes, new on every start.
- Every request is checked before its path or method is read: `Host` is
  exactly `127.0.0.1:{port}`, `Origin` is absent or the page's own, and
  the first path part is the key, compared in constant time. Anything else
  is a 403 with no detail.
- Then GET and HEAD are answered (else 405), and a name is looked up
  exactly in the list of files read at start, with `review-package.json`,
  this run's package, added to it (else 404), so no request can read
  another file.
- Two names are about the reviewer's editor (`editor-requests.ts`).
  `GET editor` says for each file of the package whether the copy on disk
  is the same, differs, is missing or leads outside the repository
  (`files-to-open.ts`). `POST editor/{number}/{line}` opens one, by its
  number in the package; it is the only POST that is answered, and only
  with the page's own `Origin`.
- Every answer carries a content security policy that allows only the
  page's own scripts, styles, fonts, images and connections, plus
  `no-store`, `nosniff` and `Referrer-Policy: same-origin`, and no
  cross-origin headers.
- Stopping closes open connections itself, so a browser left open can't
  keep the command running.

## Opening the editor

The editor is started by a small Node process of its own
(`editor-process.ts`, through the `launch-editor` package), so that its
output, and on macOS and Linux Ctrl-C, stay apart from the command's.
`open-in-editor.ts` starts that process, with a `PATH` that leads to no
program in the reviewed repository (`programs-outside.ts`), and gets back
how it went, with the reason when it failed. The adapter says which folder is
the top of the repository, and `remember-root.ts` keeps it for the command:
no answer and no file of the page holds it.

## Testing

### The fixtures, end to end

`packages/cli/test/fixture-walkthroughs.test.ts` is the end-to-end test:
for every fixture it runs the real `analyze()` once and
`buildReviewPackage()` twice with the real git adapter, formats the
Walkthroughs as JSON and text exactly as the CLI does, and
compares them with `fixtures/<name>/walkthrough.json` and
`walkthrough.txt`. It also checks that every changed line of the diff is
in exactly one story step or entry, and that every use and every fact
agrees with the rest of the Walkthrough, read from the output alone.
`helpers/package-checks.ts` judges the review package the same way, from
its output, the diff and the fixture's `base/` and `head/` folders. The
`helpers/page-*-checks.ts` files do so for what the page makes of that
package: the rows, the parts and the tables of code, and the links with their
places. The
CLI test imports core's `build-fixture-repo.ts` by relative path, so
`packages/cli/tsconfig.test.json` sets `rootDir` to the repo root; it
runs against the built core package, so build before updating the
snapshots (`pnpm build`, then `pnpm test -- -u`).

### The server and the command

The
server, the `view` command and the built page are tested in Node against
real sockets, and `built-page.test.ts` reads the real `dist/page`, so it
too needs a build first.

### The browser tests

The browser tests are Playwright files in `packages/cli/test/e2e/`. Their
shared setup (`global-setup.ts`) packs `diffthread`, `@diffthread/core` and
`@diffthread/vcs-git` once and installs them with npm in a temporary
folder. Each file then builds fixtures as repositories, runs
`diffthread view --no-open` in them and opens the page in Chromium.

- `view-page.e2e.ts` opens the page of the `hostile-text` fixture with
  every other address blocked. It opens every section and group, runs axe
  on each in light and dark, walks the page by keyboard, checks the
  console, the requests, the package contents and that nothing of the
  fixture ran, and ends the process with SIGINT, after which the repository
  must be as it was.
- `view-map.e2e.ts` tests what only a browser can show of the map: moving
  it with the mouse and the keyboard, that what has the focus is in sight,
  that every text fits its place, and axe on each state in light and dark.
- `view-code.e2e.ts` does the same for the code panel: that what is read
  stays at its place whatever changes the size, the grip, small and low
  windows, the focus by keyboard, and axe wherever code opens. Most of its
  changes are made up in the test and answered in place of the server's.
- `view-path.e2e.ts` follows a story, a card, a link and a circle: by
  keyboard alone, by a press on a line of the map, with forced colors, and
  with axe on each state in light and dark.
- `view-folders.e2e.ts` does the same for the map by folder: by keyboard
  alone and back to the stories, that no two boxes, cards or rows overlap at
  any level, that what has the focus is in sight on a small map, a press on a
  line between folders and on one between cards, forced colors, and axe.
- `view-groups.e2e.ts` does the same for the boxes of files: that all are in
  sight when the map opens, that a press on a file moves no box, that neither the
  map nor the page moves for what is in sight already, on the older maps too, that a drag
  may start on a name, that a box keeps its column, how each file and line
  looks, that the kinds of lines can be told apart on a small map, read from a
  picture, that the list of lines behind boxes has them all, that a file comes out from
  under the button for it, that the file nearest to the middle stays when the cards
  change, the keyboard, and axe.
- `view-pick.e2e.ts` picks a box and a file there: that nothing on the map moves and
  the blue frame stays the same from the press to the pick, that only the keyboard
  shows a thin line in it, that the bar keeps its height, that a drag picks nothing,
  that a line of the old code is red again afterwards, that a press on a line is for that
  line and never goes through a box, that the panel covers neither box of it, that the
  faintest line stands out under the mouse and with the focus, that the keyboard alone
  opens a line and comes back to it, that the words on the lines lie on nothing, forced
  colors, and axe.
- `view-open-boxes.e2e.ts` opens and closes boxes there: that the title stays where it is,
  by mouse and by keyboard, that closing brings back the view from before, that a picked
  file stays after Enter, that what has the focus is in sight and the page doesn't scroll,
  that a drag opens nothing, that all words of a card are there, that a small change starts
  with every card in sight, that a press on a line between two files lists its links, forced
  colors, and axe.
- `view-pieces.e2e.ts` opens the list of the pieces of a file in wide, narrow and low
  windows: that a press in it moves neither the list nor the map, that nothing above the
  code moves when the list comes or goes, how high it is, that it covers nothing, the keyboard, forced colors, and axe.
- `view-sizes.e2e.ts` holds the drawn map to the sizes that the page counted
  with, by story, by folder and in boxes of files, also with forced colors: how
  high each line is, what has to stand beside or below what, and that nothing
  covers another thing or leaves its box. In a wide, a normal and a narrow window it also checks the
  whole page: that no words are cut off and that nothing that can be pressed and
  no heading is covered. Where the panel stands beside the map, the map ends
  just above the edge of the window, or one row of tools higher in a narrow
  one. The tools above the boxes of files have one row down to 880 pixels, and the
  button for lines behind boxes has its place on the map, and among the tools in a
  narrower window. It stays where it is when it is pressed. The test also presses
  beside the thin grip, and measures a link on a line of its own.
- `view-colors.e2e.ts` measures the colors that are drawn: that the frame of
  what can be pressed can be seen in light and dark, what a frame says about a
  path and "Show only", that only the main button is blue, and with forced
  colors that every word and sign can be read and that what is left out is gray.
- `view-marks.e2e.ts` marks code as reviewed and opens it in a stand-in
  editor, whose arguments it reads: also after the file was changed and
  removed, by keyboard alone and with forced colors. It runs axe with a mark
  on the map, in the reading order and in the overview, and with each answer
  about the editor except the reasons why a button is off from the start.

They run with `pnpm test:e2e` after `pnpm build`, and in CI only on ubuntu
(the `browser` job); stopping on Windows is covered by the Node tests.
