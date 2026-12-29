# Architecture

## Principles

See the project brief / README for the full list. The two that shape
every design choice below:

1. **Deterministic.** No LLM anywhere in the pipeline. Same input, same
   output, always.
2. **Honest about gaps.** A call that can't be resolved statically becomes
   an unresolved `Edge` with a reason — never a guess, never silently
   dropped.

## Packages

```
packages/
  vcs-git/   git adapter: worktree checkout, raw diff text. The only
             package that knows "git" exists. Depends on nothing in
             DiffThread.
  core/      data model + analysis pipeline. Defines the VcsAdapter
             type; does NOT depend on vcs-git (devDependency only, for
             fixture tests). No CLI or UI code.
  cli/       (npm name: diffthread) composition root: constructs the
             git adapter and passes it to core.analyze(). Commander-based
             argument parsing + Walkthrough formatting (JSON / terminal
             text) + the local server that `diffthread view` runs. No
             analysis logic of its own.
  web/       the page `diffthread view` serves: Vite + React, built to
             static files that the CLI's build copies into its own
             package. Private; never published on its own.
```

### Why `vcs-git` is a separate package, not a folder in `core`

Originally planned as `core/src/vcs/`. Pulled out into its own package
during planning so the git/non-git seam is a **package boundary**, not
just an internal convention someone could accidentally blur. The
dependency is inverted: `core` defines a `VcsAdapter` type
(`resolveRevisions`, `getUnifiedDiff`) and `analyze()` receives an
implementation; `vcs-git` matches that type structurally without
importing `core`, and `cli` wires the two together. A future
`@diffthread/vcs-<other>` package implements the same type and nothing in
`core` changes.

### Why the CLI is "thin"

`@diffthread/cli` (published as `diffthread`) is presentation only. It
parses arguments with `commander` and renders the `Walkthrough` that
`core.analyze()` returns — as JSON or as readable terminal text. It owns
terminal-specific concerns (such as saying what a long analysis is doing)
because that's inherently a presentation concern, not an analysis one. It
never touches ts-morph, git, or the diff parser directly.

`diffthread view` makes the CLI host a local server too. That is still
presentation: core's `buildReviewPackage()` does the analysis, and the
server hands the browser the page and the package. Both commands share the
flags of an analysis (`analysis-options.ts`) and how one runs under signals
(`run-analysis.ts`).

Formatting lives in its own files: `format-json.ts`, `format-text.ts`
(header and sections), `format-steps.ts` (stories and their steps) and
`line-ranges.ts`. `--timings` is timed in the CLI: `analyze()` only
reports each stage as it starts through `onStage`, and the CLI reads the
clock (`CliDeps.now`), because core never reads wall-clock time (see
DECISIONS.md, "Stage timings: core reports, the CLI times").

### The page and the local server

`packages/web` builds a static page with Vite and React: `index.html`,
one script, one stylesheet, an icon and `THIRD-PARTY-NOTICES.md`, the
licenses of the packages the script bundles. Every link in it is
relative. The CLI depends on `@diffthread/web` as a dev dependency only,
so `pnpm build` builds the page first; the CLI's build then runs
`tsc -b` and `scripts/copy-page.js`, which replaces `dist/page/` with the
page's `dist/`. The published `diffthread` package holds `dist` only
(its `files`), so the page ships inside it and nothing is fetched at run
time.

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

The editor is started by a small Node process of its own
(`editor-process.ts`, through the `launch-editor` package), so that its
output, and on macOS and Linux Ctrl-C, stay apart from the command's.
`open-in-editor.ts` starts that process, with a `PATH` that leads to no
program in the reviewed repository (`programs-outside.ts`), and gets back
how it went, with the reason when it failed. The adapter says which folder is
the top of the repository, and `remember-root.ts` keeps it for the command:
no answer and no file of the page holds it.

Reviewed code is only ever shown as text: lint bans every way of
rendering raw HTML in `packages/web/src`. See DECISIONS.md, "Local server
for `diffthread view`", "The page ships inside the CLI package", "Page
tools on Node 20", "Opening the browser", "`diffthread view` analyses,
then serves one review package" and "Reviewed marks and opening the
editor".

### Inside the page

The page gets its data through one interface, `ReviewHost`
(`host/review-host.ts`): `loadPackage()`, `lookAtFiles()`, which says what the
reviewer's own copies of the files are, and `openInEditor()`.
`host/local-host.ts` implements it for `diffthread view`, by requests to
addresses next to the page.

`model/` turns the package into a `Review`, what the page shows: each
story with its pieces, places, sizes and ties to other stories, the facts
by kind, the gaps by reason and the set-aside files by group. These are
plain functions without React. They count, group and look up. Seven things
they work out themselves: which changed lines of the set-aside files are in
no story and no group (`set-aside-files.ts`), how the cards of a story hang
together on the map (`story-tree.ts`), how the two sides of a file line up
(`code-rows.ts`), what is on a path (`paths.ts`), where a link leads through
code without a card (`links-past.ts`), which files belong together
(`file-groups.ts`), and how far away code is from a pick (`reach.ts`). `app/app.tsx` loads the
package and shows one of two messages when that fails: nothing answers,
or the page can't show the answer. `app/review-page.tsx` holds the sections
(`overview/overview.tsx`, `map/map-section.tsx`, `lists/gaps-section.tsx`,
`lists/set-aside-section.tsx`); the open one is the address's hash, so links and
the browser's Back button work. The
names and explanations of every kind of fact, gap and set-aside file are in
`text/words.ts`.

`map/` draws the map. Plain functions work out all of it, so the same
change gives the same map: `model/story-tree.ts` which cards and links each
story has, `card-text.ts` which lines of text a card shows and so its size,
`layout.ts` where each box, card and line stands, and `view.ts` where the
map is moved to. React Flow only moves and zooms the result (`map-view.tsx`,
`use-map-moves.ts`). What the reviewer chose, such as the open stories
(`map-state.ts`), is kept in `app/page-memory.ts`, which belongs to
`app/review-page.tsx`, so it lasts while another section is open. See
DECISIONS.md, "The map of the stories".

The map stays where it is for what is all in sight already. When it has to move,
`view.ts` has two ways. What the reader goes to, with Tab, an arrow key or from
another section, gets free room around it (`bringIntoView`). What the map only
follows, such as the card or the file whose code is open, or the box further to the
right of a line whose links are listed, comes just into sight
(`moveIntoView`). So it goes along evenly with the edge of the code panel, where
free room would make it jump. It gets free room too when more than 48 pixels of it
are cut off at once, which is more than a step of an arrow key on that edge.

A small map can go on below the window of the browser, which `view.ts` doesn't
know. For what gets the focus there, the browser would scroll the page. So the
lower edge of a small map keeps its free room, also for what is in sight: on one
at its least height for everything, and on one narrower than 710 pixels for what
the reader goes to.

On the map with boxes of files a spot is a box, a file in it or a card in that, and
`view.ts` finds it at the smallest of them that the map shows: at the card, else at its
file, else at the title of its box. An opened file has its place at its title, as a box
has, and the light on a picked one passes over all of it. The title of what is opened can
be wider than the window, so with the focus only the name in it is brought into sight.

When the places change and nothing is picked, `placeAfter` keeps one spot where it is
on the screen. On the map with boxes of files that is the file nearest to the middle, or
in an opened box the title of a file or a card, first of those all in sight, and one whose
box has a line before one without: a box without a line may stand elsewhere with the other
cards. Of two as near it is the first in the order of Tab. When the map then ends more than 24 pixels beside empty space, although more of it
could be in sight, it slides back to its margin, or until all of it is in sight. A map
that stood that way before stays. The two older maps don't move across when their whole
width still fits, nor down when all of them does.

The sizes of text and the spaces that these functions count with are in
`ui/values.ts`, and the styles have the same ones in `ui/values.css`. For one
list, a build step would have to write the styles, or the page to read its own
style file. So there are two: a unit test compares them, and a browser test
compares heights and places on the drawn map with what was counted.

The map can also be grouped by folder. `model/folders.ts` works out the
levels once for a change: at each level the folders with their cards, sizes,
warnings and links to other folders, and which card here stands for a card of
a story. It starts from `model/placed-code.ts`, which has each piece of code with
a card once, in reading order. `folder-text.ts` and `folder-layout.ts` do what
`box-text.ts` and `layout.ts` do for stories, and `path-on-folders.ts` what
`path-on-map.ts` does. For both maps, `model/links-past.ts` finds which code with
a card a link leads to through code without one, and whether only the old code
went there from that link. `path-ways.ts` picks the two cards or closed boxes for
such a line, and draws it once, as an old one only when all links between them are.
`drawn-map.ts` places the one of the three maps that the state asks for, and
`story-map.tsx` draws it, by `stories-on-map.tsx`, `folders-on-map.tsx` or
`boxes/groups-on-map.tsx`; what these share is in `both-maps.tsx`. See
DECISIONS.md, "The map by folder".

The model also sorts the files into groups that mostly use each other. They start from
`placed-code.ts` and `links-past.ts` too. `model/card-links.ts` has the links between
each two cards once for each direction, direct or through code without a card, and which
link of the code opens for them: the direct one, or else the first one of a way. Of
several ways one of the new code goes first, and then the one whose next code comes first
by its file, its line and its name.
`model/file-groups.ts` starts with each file alone and joins the two groups that gain
most by it, until none gains. It names a group after its most used code, and files
without a link to another one on the map come last. `model/group-links.ts` has the links
between each two groups, and between each two files of one group. All of them count in
whole numbers, and every order of groups, files and links ends with the reading order, so
the order in which cards and links come in changes nothing. See
[DS-001-map-layout](designs/DS-001-map-layout.md), "Groups".

`map/boxes/` places these groups as boxes of files. `group-layout.ts` puts it together:
from the groups and their links to the place of each box and file and the points of each
line, once compact and once detailed, and both are kept. `file-names.ts` gives the short
names, and `box-sizes.ts` how large a box is with its files in one, two or three
columns, or in any number for the files on their own. `linked-boxes.ts` puts the boxes
that have a line in columns. It fills them (`columns.ts`) in twenty orders
(`starting-orders.ts`), compares what each way costs (`arrangement-cost.ts`), and makes
the cheapest ones better by swapping and moving boxes (`better-places.ts`). It guesses
how many lines will cross (`straight-guess.ts`), draws the lines of the best three, and
keeps the best map. When a line finds no way, it tries more room between the boxes. The
detailed map takes the columns of the compact one. `box-lines.ts` draws all lines of a
map, each in a lane of its own (`find-way.ts`, on the grid of `lane-grid.ts`), or
straight when there is no free way (`straight-line.ts`). `boxes-without-line.ts` puts
the other boxes in rows, below or beside. The limits count what was looked at and not
time, and nothing is measured in the browser. Weights come from halving and adding 1,
and places are whole numbers, so no sum depends on the order of the links.
`opened-box.ts` places the inside of a box with its files opened, by the same search
with less room between two files, and the detailed files take the columns of the
compact ones too. `card-in-box.ts` says what each card shows and how wide that is, and
`file-shapes.ts` how large a file is with its cards in one column or in more.
`open-layouts.ts` gives the map for any set of open boxes. A search of its own for each
set could put every box elsewhere, so all of them keep what the closed map has: the
columns and the order in them, and for each kind of cards the shape of each closed box,
and the side and the rows of the boxes without a line. The places are worked out again
from these, and the lines are drawn anew. The file keeps the closed maps, the inside of
each box that was opened, and the last map for each kind of cards, so the same question
brings the same object. The map never depends on what was open before.
Which boxes are open is part of the map's state, so it lasts with other cards, with the
panel open and in another section. As long as nobody opened or closed one, the state
says nothing about it, and `open-layouts.ts` asks `starts-open.ts` once whether the change
is small: whether its whole map, compact and with every box open, fits at 60 % in the
fixed room that the places are chosen for. The window is never asked. For a big change that
is known early, from the smallest areas of its files or from the first boxes that are too
large together. A small change starts with every box open, and its columns come from that
map. The round button on a box (`box-button.tsx`) opens and closes it, and so does Enter on
a box that is picked. On a closed file that is picked, Enter opens its box
(`keys-on-groups.ts`). The title of the box stays where it is on the screen, so a box grows to
the right and down, and its button can leave the window. When the name in the title is out of
sight, the button stays instead. After Enter on a file it is the file that stays, and the box
grows around it. The map slides only for the keyboard: when the file that was used is out of
sight, or neither the name in the title nor the button is in sight.
`groups-on-map.tsx` draws the map: the lines below (`lines-of-groups.tsx`, each a
`box-line.tsx`), above them each box where it was placed (`group-box.tsx`) with its
files (`file-button.tsx`), and on top the words on the lines and the frames at the ends of
a line that stands out, under the mouse or with the focus. An opened box has on its own
ground first the glow of a picked file, then the lines between its files with their light
(`lines-in-box.tsx`) and the words on them, and above these the files with their cards
(`files-in-box.tsx`, `opened-file.tsx`, `card-button.tsx`). The glow of a picked card lies
in its file. A card is drawn again only when what it shows changes. So the function that it
calls with the focus stays the same one, and asks for the newest places only then.
A press on a card picks it and opens its code, and the map stays where it is. When the
panel closes, the focus goes back to the card, or to the title of its file while that is
what is picked.
`nearest-spot.ts` says where an arrow key goes from the box, file or card with the focus.
It measures from edge to edge and counts the room to the side twice, so what is straight
ahead wins over what is nearer but further to the side. A box or an opened file counts as
its title, because what is in it fills the rest. Of two as near it is the first in the
order of Tab, and where there is none, the key moves the map.
`line-stops.tsx` gives each box one unseen button for each of its lines, after its
files, and each opened file one for each of its lines, after its cards. Those of one box, or
of one file, are one stop for Tab, and the arrow keys go from one to the next in the order
of the boxes or files at the other end. The one that was reached last keeps that stop for as
long as the map is drawn. Each button stands where its line meets the box or file, for a
screen reader. The map takes that place from the layout when it moves for the focus.
`map/boxes/line-text.ts` says what a line links and how it stands to the pick.
`app/page-memory.ts` keeps what `open-layouts.ts` worked out, so another section or
another way to group doesn't work it out again. A press on the title of a box picks
the box, and a press on a file picks the file and opens its code. A press on a line
picks the line and lists its links, or opens the only one; what takes that press lies
above the lines, and stays there when a pick puts a line in another layer. It is
narrow enough that a press right on a line is never for the one beside it, and it is cut
out where a box lies, so that no line is pressed through a box. A line between two files
of an opened box is pressed the same way, and the places for it are cut out where a file
lies, by a name that each box has for itself. Escape or a
press on the ground lets go. `group-legend.tsx` explains the marks of this map.
`lines-behind.tsx` makes the list of the lines without a free way, between boxes and then
between the files of opened ones, which the code panel
shows without knowing what is in it. Its button, `lines-behind-button.tsx`, stands on
the map: `map-and-panel.tsx` gives it a place there, and what `view.ts` brings
into sight ends above it. What stays where it is when the cards change may lie under it.
In a window under 880 pixels it is among the tools of `map-toolbar.tsx`: the panel
opens below the map there, and the lower edge of the map moves up for it.
`panel-below.ts` says which of the two it is. At any width its list opens without a
scroll of the page, unless its title would be out of sight. See
[DS-001-map-layout](designs/DS-001-map-layout.md), "The numbers".

What a pick shows on the map with boxes of files goes from card to card.
`model/reach.ts` goes from what is picked to its users and theirs, and by itself to
what it uses and what that uses, through code without a card. It says for each card in
which direction it is linked and how many steps away, and what a link between two cards
and several pieces together show of that. `model/pick-counts.ts` counts the pieces, and
says of each number whether there may be more. `map/boxes/lit-groups.ts` says what each
box, file, card and line of the map with boxes shows, and how many steps away a line is. For
a picked line, or a link that the panel leads to, it says which box, file, card and line that
is: a line by the links it stands for, because two files of one box can both hold an end of
the picked links without a line of them between.
`map/boxes/pick-on-groups.ts` puts these together, and is the one place that decides what
this map shows of a pick: the look of each box, file and line, the words on the lines, and
what the bar says. For an opened box it also has the looks of its cards and of the lines
between its files, and their words. A story, a circle or the links between two folders
show nothing here.
`lines-of-groups.tsx` draws the glow of a picked box and then the lines, in one layer for
each strength, with the light on both. It draws the line under the mouse, and the one with
the focus, a second time above the others (`map/pick/pointed-line.tsx`), because a line
can't be stronger than its layer, and the frames at their ends above the boxes. It keeps
which lines those are by itself, so that no box and no other line is drawn again. An opened
box does the same for the lines between its files. The glow
of a picked file lies in its box with its light, below the files, and the light on the
frames above all boxes.
`map/pick/pick-text.ts` has the words for a pick. They never say zero, because a use that
couldn't be followed may be behind it. Today's two maps use `paths.ts`, and the
map by story keeps it: a path also holds code without a card, and says nothing about
direction or distance. See
[DS-001-map-layout](designs/DS-001-map-layout.md), "Something is picked".

What the reviewer follows (a story, a piece of code, a link, a circle, the
links from one folder to another, a file, a box of files, or the links between
two boxes or two files of one, all or one of them) is one value in the map's state. On today's two
maps a file or a box has the path of all its pieces, and a link between two boxes
through code without a card its whole way. In `model/`, `code-links.ts` and
`connections.ts` make the one list of links, each with its places, that the
panel's lists and the paths share, and in which a line of the map is looked
up; `paths.ts` says which code and links are on a path and, with
`followed-code.ts`, where it may go on, and `circle-steps.ts` which line makes
each step of a circle. `map/path-on-map.ts` finds the cards
and lines for a path, and `path-words.ts` what is said about it. See
DECISIONS.md, "Following a path".

`map/pick/` has what a pick adds to any map, such as its glow (`glow.tsx`) or
the end of a line on what is lit (`line-end.tsx`), and how a line stands out
(`pointed-line.tsx`). The map with boxes of files shows
them. The components there only draw: the map says where each one stands, and puts it in
its layer. The glow comes first on its ground, and all that stands there has a
`position`, or the glow would lie above it.

The light that passes over a pick is there too. The map with boxes of files shows it.
`light-times.ts` works out once when each part of it moves, from the places of the
pick and its lines and from the zoom, and reads no clock. `moving-light.tsx` draws
it in three layers, on the glow, on the lines and on the frames, and the map hands
all three the same start. Each shape has one animation of the browser that repeats
with the length of a round, so nothing counts time while the light runs, and it
stops when its layer is taken away. Its values are in `light-values.ts`.
`light-of-pick.ts` says whether there is a light: not when the reviewer stopped it with
the button "Moving light" (`map-toolbar.tsx`), and not for a reader who asked their
system for less motion or for high contrast colors, which `reader-wishes.ts` listens
to. It gives the light its start. The light starts anew for another pick, for another
kind of card, and when it is switched on. While the map is moved, it goes on as it was.
From the first step of a zoom it is out, and once the map rests a new round starts,
because its speed is one of the screen. `useRestingZoom` in `use-map-moves.ts` tells the
two apart by the zoom of each step. React Flow says 150 ms late that a move is over, so
the end of an earlier move doesn't count while a zoom goes on.
`map/boxes/light-on-groups.ts` tells the light which box or file
is picked and which lines are lit in full, from what `pick-on-groups.ts` decided. In an
opened box that is the card or the whole frame of the file, and the lines there run from
file to file. All places count from the corner of the map, so that the times are right, and
only the path of a line in a box from the corner of that box, as the line itself does.
`light-of-pick.ts` divides the light into that on the lines between boxes and that in each
opened box, which draws its own, with the start that all of them share.

On the map with boxes of files, words stand on the lines that are lit in full.
`map/pick/line-words.ts` says where. It uses plain
arithmetic, without a root or an angle, and stops after a number of tries and
never after a time, so every computer finds the same places. An opened box with such a
line has a search of its own, inside its frame, and all searches for a pick share that
number equally.

What is reviewed is a set of pieces in `app/page-memory.ts`, so it lasts until
the page is loaded again; `model/reviewed.ts` marks and counts them.
`host/editor.ts` asks for the state of the files, again on coming back to the page
while one can't be opened, and hands it, with the way to open one, to the
button in the code panel, and `model/editor-target.ts`
says which file and line belong to a piece of code, or why there is none.
See DECISIONS.md, "Reviewed marks and opening the editor".

`code/` shows code: beside the map in the code panel, and in the lists of
the gaps and set-aside sections. Here too plain functions decide what is
shown. In `model/`, `code-rows.ts` lines up the two sides of a file by its
hunks, `line-owners.ts` says which piece or set-aside group each changed line
belongs to, `code-parts.ts` which files and lines hold a piece's code,
`gap-marks.ts` where the gaps of a file sit, `place-marks.ts` where the
places of a link sit, and `code-uses.ts` what a piece uses and what uses it.
In `code/`, `shown-rows.ts` says which lines are open, `table-rows.ts` which
rows and labels the table has in one or two columns, and `line-text.ts` how a
line is split and what is written out. The panel's state (`panel-state.ts`)
holds the trail of opened code, with the file that it was opened with, whose
pieces `pieces-of-file.tsx` lists, or that the list of the map is open, and
which button gets the focus when it closes; it is kept next to the map's.
Below the trail can lie a line between two boxes, or two files of one, whose links
`links-of-line.tsx` lists, so that the way back from their code leads there.
A line that the keyboard opened keeps the box where that was, and gets the focus
there when the panel closes.
The two meet in `panel-actions.ts`, where opening code also picks it, or the
file or the line that was pressed, and moves the map to its card, and in
`map/map-and-panel.tsx`, which gives each its room. `code-place.ts` keeps
what is read where it is on the screen. See
DECISIONS.md, "The code panel".

Three display rules are written twice, in `model/` and in the CLI's text
output: the place that names a piece of code, the stories that hold the
rest of a set-aside file, and the code a test file tests. The page can't
import the CLI, and core's types hold no display rules. A test compares the
two over every fixture. The words of the answers about the editor are written
twice too, in `host/review-host.ts` and in the command's `files-to-open.ts` and
`editor-requests.ts`; a test compares those as well.

The styles stand in three kinds of files. `ui/values.css` is the list of the
values, by name. `app/styles.css` has the rules for the whole page, and for
every part without a style file of its own. A component can have its styles in
a CSS Module next to it: a shared one in `ui/`, such as
`ui/section-tabs.module.css`, and one that belongs to the map alone in the
map's folder, such as `map/pick/glow.module.css`; Vite builds these into the
one style file of the page and gives their names another form, so they can't
meet the names of another file. A test compares the names in the styles with
those that the components give. How such a component is written is in
`packages/web/README.md`.

Text from the reviewed change (names, paths, refs, messages) is shown
through `SourceText`, or `visible()` in a label, and a line of code through
`segmentsOf` (`code/line-text.ts`). See DECISIONS.md, "How the page shows
reviewed text" and "The code panel".

### What the page may import from core {#core-types}

Core has two entry points. The root one, `@diffthread/core`, holds
everything, so it loads ts-morph and Node modules. The second,
`@diffthread/core/types`, is `packages/core/src/types/`: types, constants
and pure helpers, with no import from outside that folder. The page imports
core through the second only. Lint reports any other import of core in
`packages/web/src`, and `core-types-bundle.test.ts` bundles the whole entry
point with Vite and fails when anything else comes with it. See
DECISIONS.md, "The page imports only core's types".

## Data flow

```
repoRoot, baseRef, headRef? (adapter default: HEAD), VcsAdapter (from cli)
        |
        v
  [adapter] resolveRevisions ---> { baseCommit (merge-base), headCommit,
        |                           headRef, basePath, headPath, remote? }
        v
  [adapter] getUnifiedDiff -----> git-style extended unified-diff text
        |
        v
  [core]   parseDiff -----------> FileDiff[]              <-- VCS-agnostic from here down
        |
        v
  [core]   loadProjects --------> LoadedProjects { project, base, head, warnings }
        |                         (one tsconfig, both worktrees, packages from the checkout)
        v
  [core]   mapHunksToSymbols ----> { changes, formattingOnly: SymbolChange[],
        |                           unattributedHunks (each with a reason),
        |                           resourceOwners, linkedResources, warnings }
        |
        v
  [core]   bucketMechanical -----> { storyChanges: SymbolChange[],
        |                           mechanicalChanges, testChanges,
        |                           changedTests: { imported, unresolved } }
        |                         (changedTests: run-only, for findFacts; `unresolved` also
        |                          goes into the Walkthrough)
        |
        v
  [core]   buildChangeGraph -----> ChangeGraph { edges, context, typeInfo, warnings,
        |                           declarations, callSites, directCallers, edgeUses,
        |                           symbolRanges }
        |                         (context: ContextGraph { symbols, edges, frontier };
        |                          declarations, callSites: run-only positions;
        |                          directCallers: run-only, past the caller cap too;
        |                          edgeUses: where each edge is made, into the Walkthrough;
        |                          symbolRanges: the lines each symbol is on, also into it)
        |
        v
  [core]   findEntryPoints ------> SymbolId[]
        |
        v
  [core]   orderStories ---------> Story[]
        |
        v
  [core]   findFacts ------------> Fact[]
        |
        v
  assembled into a single Walkthrough (analyze() in packages/core/src/analyze.ts)
        |
        v  only in buildReviewPackage(), before the checkouts are removed
  [core]   collectCode ----------> { sources: FileCode[], setAside: SetAsideFile[] }
        |
        v
  ReviewPackage { walkthrough, sources, setAside }
```

Each arrow is a pipeline stage in `packages/core/src/pipeline/`, one file
per stage, matching the brief's six stages (`resolve-revisions` covers
stage 1, `parse-diff` is the stage 1b split described below, and
`bucket-mechanical` is stage 6, run before the graph so that the graph,
`findEntryPoints`, `orderStories` and `findFacts` all get its
`storyChanges`; `find-facts` and `collect-code` came later, for the web
UI). `packages/core/src/analyze.ts` is the only file that calls them, in
order: `analyze()` gives the Walkthrough, and `buildReviewPackage()` runs
the same stages and then `collect-code`. Nothing else in `core` or `cli`
calls an individual stage directly.

`parse-diff` shares one internal file, not exported from the pipeline
barrel, with `map-hunks-to-symbols`, `bucket-mechanical` and
`collect-code`: `file-diffs` (the path a changed file goes by, the order of
changed files, and one key per changed line).

`load-projects` loads the base and head ts-morph Projects from the same
tsconfig. Three internal files support it and are not exported from the
pipeline barrel: `checkout-resolution` (the resolution host: worktree
first, then the user's checkout for bare package imports, never outside
the checkout root), `load-in-chunks` (parses the program's files in
chunks, yielding and checking the abort signal between them) and
`unresolved-imports` (turns the imports that stayed unresolved into
`metadata.warnings`, or into the "dependencies are not installed" error).
`LoadedSide.resolveModule` resolves an import from any file of a
checkout, in the program or not, with the same resolution, recording no
gap and leaving `resolvedImport` unchanged; `bucket-mechanical` uses it
for test files. It shares the loader's lookup caches on purpose, so they
fill earlier when the change has test files; that changes no answer.
Shared with `map-hunks-to-symbols` (through `angular-resource-links` and
`resource-changes`): `sideWarnings` from `unresolved-imports` (labels each
warning with the sides it appears on; `build-change-graph` uses it too, for
its template warnings) and, from `util/`, `findWithExactCase` (a repo-relative path as
stored, each segment matching its case exactly, given a directory-listing
function) and `errorCode`.
See DECISIONS.md, "Project loading".

`map-hunks-to-symbols` reads only the parsed source files of the program
(`LoadedSide.projectFiles`), never the type checker. Nine internal files
support it and are not exported from the pipeline barrel: `symbol-index`
(the symbols a file declares, with their names, kinds and spans, and a
symbol's first declaration), `parsed-side` (one file on one side: its
symbols by name, with their tokens cached), `lineless-symbols` (the symbols
that changed without a changed line of their own, and the line each is
declared at),
`line-span` (a line's text extent and which symbol spans hold it, shared
by the index and line ownership, and a position's line counted as git
counts it, in a source file or in plain text, used by `lineless-symbols`
and by `build-change-graph`'s `symbol-walk`, `graph-positions`,
`template-edges` and `symbol-ranges` helpers), `hunk-slices` (the owner of each changed
line, and slicing a hunk per owner, with changed blank lines kept with the
code they touch), `signature-text` (a symbol's printed declaration without its body),
`own-tokens` (a symbol's own tokens and the symbols nested in it, for
formatting-only detection and for `lineless-symbols`),
`unattributed-reason` (the reasons a line has no symbol; the barrel
re-exports the constant through the stage) and `owner-keys` (the slice
owner keys `hunk-slices` groups by).
Three more attribute template and style files: `angular-resource-links`
(Angular-specific: the files each component links through `@Component`,
where each link is written, the references it can't link, and a
component's inline `template:`),
`resource-owners` (one side's owner of each linked file, with each linking
class's decorator-string offsets) and
`resource-changes` (slices and classifies the hunks of linked files). Links
are read on every run. `angular-resource-links` shares two files with
`bucket-mechanical`: `stored-files` (a path as it is stored on one side, the
same on every file system; `edge-targets`' `TargetSide` holds it) and
`value-in` (an expression without the parentheses and types around it). Besides the changes, the stage returns
`resourceOwners` (the classes that use each changed template or style
symbol), `linkedResources` (every linked file of each side with its symbol,
its classes under that side's paths and, for each class, the offsets of the
decorator strings that name the file, for `buildChangeGraph`) and
`warnings`, which `analyze()` merges into `metadata.warnings`.
`next-turn` (yield to the event loop) is shared with `load-in-chunks`:
the loader yields between chunks of files, the mapper between files and
`angular-resource-links` between chunks of files, and each checks the
abort signal every time. See
DECISIONS.md, "Symbol mapping", "Signatures are printed declaration
syntax", "Formatting-only is decided per symbol on its own tokens",
"Angular templates and styles: linked resources" and "Symbols with no
changed line of their own".

`build-change-graph` walks each changed symbol's declaration through the
type checker and returns its outgoing edges, the unchanged context around
the changes (callers and callees, with their frontier), and each change's
parameter and return annotations, and, for the run only, where each changed
symbol is declared, where each resolved edge's call sits and every direct
caller of each changed symbol, those past the caller cap too
(`declarations`, `callSites`, `directCallers`), and every place in
TypeScript code and in
Angular templates where each edge is made (`edgeUses`, which goes into the
Walkthrough, one entry per edge), and the lines each changed and context
symbol is on (`symbolRanges`, which goes there too). Fourteen internal
files support it and are
not exported from the pipeline barrel: `template-edges` (template symbols
as graph nodes: their bindings, links and callers, every place each
template edge is made, and the warnings of changed templates; it knows no
framework, and `build-change-graph` hands it Angular's rules),
`angular-template-bindings` (Angular-specific: parses a template with the
bundled `@angular/compiler` into the members it calls, reads and writes,
with every place each is named and whether that place could be confirmed,
and the pipes and elements it uses), `literal-offsets` (maps an offset in
an inline template's string literal back to the class file, up to the
literal's first backslash), `symbol-walk` (one symbol's outgoing
edges and every place it makes each, cached per side and symbol for the run, and the located symbol and
template types the walk, the search and the templates share), `reference-search` (a
symbol's callers: the language service's reference search proposes
candidates, and so does a search for the classes that inherit a
constructor, through `extends` clauses and the variables and default
exports that hold a class; each candidate's own walk decides),
`inherited-constructor` (the constructor a class without one runs:
follows each `extends` expression by its type, up the chain, for the walk
and for `super(...)`; it also tells the subclass search which class an
`extends` clause belongs to and whether it has a constructor), `context-expansion`
(the level-by-level expansion, its caps, frontier and the signature-change
flag), `edge-targets` (classifies what a call, type or reference targets,
in a fixed order, names a target's symbol and remembers where each side
found it),
`edge-hints` (the `toHint` text of an unresolved edge), `graph-positions`
(turns the walks' positions into `declarations`, `callSites` and
`edgeUses`, template uses included, gives `context-expansion` a symbol's
line, and holds the order of two declarations, which the stages after this
one share), `injection-token`
(the dependency-injection checks: a constructor parameter decorated with
`@Inject(token)`, a property initialised with `inject(token)`),
`react-state-setter` (whether a local variable is the setter of React's own
`useState`, for `edge-targets`, which hands it the look-ups it needs),
`symbol-ranges` (the runs of lines a symbol's code is on, on both sides:
its spans in `symbol-index`, or every line of the files a template or
styles symbol stands for; it joins runs that touch in one pass, relying on
`symbol-index` giving a symbol's spans in file order) and
`type-info` (a change's annotations; the barrel re-exports `ChangeTypeInfo`
through the stage). It shares `angular-resource-links` (a component's
inline template, as text and as the literal it was read from) and `resource-owners` (the linked-file types, their `path#name` key and
whether a linked file is the same symbol on both sides) with
`map-hunks-to-symbols`, and `value-in` with it and `bucket-mechanical`; it shares `symbol-index` (to name a target's symbol and find a change's declarations, and `Span` and `compareSpans`, which `angular-template-bindings` and `template-edges` use for places too)
and `signature-text` (its printer, for type annotations) with
`map-hunks-to-symbols`, `line-span` (a node's start and end line and column, an offset's in a template's text, or a text's last line, counted as git counts lines) with
the index and line ownership, and `next-turn`
with the loader and mapper: it
yields between chunks of changes and between the searches and walks of the
expansion, and checks the abort signal each time. See
DECISIONS.md, "Change graph edges: what is repo code, and how a target is
classified", "Step type info: annotations as written", "Context expansion:
how the graph grows around a change", "Affected by a signature change",
"Bundled Angular compiler", "Angular template edges", "Uses: where each
link and gap sits", "Uses in Angular templates", "Symbol ranges: the
lines each symbol is on" and "React's state setters are external". It reads
`LoadedSide.resolvedImport`, the loader's own record of the file each
import resolved to, so an import the checker gives no symbol is told apart
from one that resolved to no file. `util/` holds `slashed` (backslashes to
forward slashes), which the loader and this stage both use.

`bucket-mechanical` sorts the changes into the stories and the mechanical
and test buckets; see DECISIONS.md, "Mechanical and test buckets". Six
internal files are private to it, not exported from the pipeline barrel:
`test-imports` (the repo symbols a test file imports by name, for
`testChanges`, and all that it reaches, for the fact `no-changed-test`),
`import-requests` (the imports and loads written in a file), `passed-on`
(what a file exports from other files), `imported-code` (the code behind an
import, through the loader's `resolveModule` and the checker),
`exported-code` (what an exported name stands for, and what its value holds)
and `without-code` (whether an import that finds nothing can't hold reviewed
code). It shares
`is-under` (whether a symbol is written inside another) with `find-facts`;
`file-rules` (the lockfile, generated, config and test-file name rules, and
`isScriptFile`, which the mapper's files also use) with
`build-change-graph`, whose `edge-targets` treats a test file as external
(DECISIONS.md, "Test files are outside the graph"); and `head-paths` (a
renamed file's head path, and its base path from that) with
`build-change-graph`, `resource-changes` and `collect-code`. It names a
test's imports with `edge-targets` (`TargetSide`, `isAlias` and
`moduleSpecifierOf`) and `symbol-index` (the path of a namespace), writes out
a load whose path is worked out while running with `edge-hints`, and counts
changed lines through `file-diffs`, with `changedLineNumbers`, which sits beside
`DiffHunk` in `types/diff.ts` and is exported from core so the CLI and its
end-to-end test number lines the same way.

`find-entry-points` and `order-stories` share one internal file, not
exported from the pipeline barrel: `story-links` (the links between changed
symbols, directly or through unchanged code, with each link's `via`, the
symbol order and the children order), built once per stage call from
`changes` and the `ChangeGraph`, so both stages agree on what reaches what.
`findEntryPoints` takes the strongly connected components of those links
and gives one entry point per component no other component reaches.
`orderStories` walks from each entry point, and first from each symbol
shared by three or more stories, depth first in children order. Both use
`line-span`'s position order, and `graph-positions`' key for a
`(from, to)` pair and order of two declarations (the symbol order, which
`find-facts` uses too), and `orderStories` sorts each step's edges with
`symbol-walk`'s edge order, the one `ChangeGraph.edges` is sorted by. See DECISIONS.md, "Story ordering: cycles",
"Story ordering: entry points, steps and via" and "Shared-symbol ownership".

`find-facts` works out what a reviewer can check about the changed symbols
(`Walkthrough.facts`): callers that were not updated, circular
dependencies, gaps, wide use and code that no changed test imports. It is
the last stage that makes the Walkthrough, and searches no code: it reads
the changes, the graph with its run-only `directCallers`, the stories, the
mechanical changes and what the changed tests import. One internal file is private to it, not
exported from the pipeline barrel: `circles` (which links close a circle,
and the shortest way round, given the links as pairs of keys, the changed
symbols in the order the stories show them and the order that breaks ties).
It shares `full-steps` (the symbols that steps show in full, in order), also
outside the barrel, with `order-stories`: each checks that no change is
missing from the stories. An unchanged symbol counts as declared at
`line-span`'s start of a line.
See DECISIONS.md, "Review facts: what each one means" and "No changed test".

`collect-code` runs only for a review package, and is the one stage that
reads the finished Walkthrough. From the two checkout folders it reads the
text of every file `symbolRanges` points at, on each side, and it gathers
the diff of every changed file whose changed lines are not all in a story
step or a mechanical entry, and of one without changed lines that no entry
with hunks stands for, such as a pure rename. It leaves out what is binary,
too large or not UTF-8, says why, and checks the abort signal before each
file and at the end. See
DECISIONS.md, "Review package: the Walkthrough with its code".

### The VCS boundary {#vcs-boundary}

The adapter contract is **git-style extended unified diff text** — a
format, not a VCS (`hg`, `svn` and `jj` emit it with `--git`). `parseDiff`
splits it per file, reads the extended headers itself (new/deleted file
mode, rename from/to, binary, quoted paths) and uses the `diff` npm
package (`parsePatch`) only for hunk bodies, returning `FileDiff[]`. jsdiff
alone drops those headers, so pure renames and binaries would vanish (see
`docs/DECISIONS.md`, "Diff text contract: git-style extended unified diff;
core parses headers"). A future non-git source only needs to produce the
same text format. No `core/src` file imports `@diffthread/vcs-git` — it's
not even a runtime dependency — and nothing past `parseDiff` knows git
exists; `SymbolId.repoId` and `RepoRef` are the only VCS-adjacent concepts
visible below this line, and they're repo-identity concepts, not git
concepts.

M1 compares **commits only**: the base is the merge-base of base and head
(PR "Files changed" semantics), head defaults to `HEAD`, and both are
checked out into temporary, PID-locked worktrees, so uncommitted or
untracked files never reach the analysis. Absolute paths live only in the
runtime `ResolvedRevisions`, never in the Walkthrough JSON.

## Data model

Defined in `packages/core/src/types/`, one file per concept
(`repo.ts`, `symbol.ts`, `diff.ts`, `file-diff.ts`, `side.ts`,
`source-position.ts`, `edge.ts`, `edge-uses.ts`, `unresolved-reason.ts`,
`symbol-ranges.ts`, `context-symbol.ts`, `frontier.ts`, `context-graph.ts`,
`step.ts`, `story.ts`, `mechanical-change.ts`, `test-change.ts`,
`unresolved-test-import.ts`, `fact.ts`, `walkthrough.ts`, the review package's `left-out-reason.ts`,
`file-code.ts`, `set-aside-file.ts` and `review-package.ts`, and
the runtime-only `vcs-adapter.ts`). The Walkthrough is treated as a versioned
public contract — see `SCHEMA_VERSION` in `schema-version.ts`; bump it on
any breaking change to a type it reaches.

Key design points (see inline doc comments on each type for full detail):

- **`SymbolId` carries a `repoId`, always** — even though M1 only ever
  produces one `RepoRef` — so that merging Walkthroughs from multiple
  repos later (see Roadmap) never requires reshaping this type.
- **`Edge` is a discriminated union on `resolved`** — a resolved edge has
  a `to: SymbolId`; an unresolved one has `toHint` + `reason` instead.
  This makes "did we actually resolve this" a type-level question, not a
  nullable-field convention that's easy to forget to check.
- **Where an edge is made is a table, not a field on `Edge`** —
  `Walkthrough.edgeUses` has one entry per edge, with its uses in
  TypeScript code and in Angular templates (none for a shared template or
  styles file's link back to a class), because several stages merge edges
  by key and positions on `Edge` would overwrite each other. See
  DECISIONS.md, "Uses: where each link and gap sits" and "Uses in Angular
  templates".
- **Facts are a table too, not fields on `Step`** — `Walkthrough.facts`
  is one sorted list of a union on `kind`, because a symbol can have two
  steps and a circular dependency belongs to a link. See DECISIONS.md,
  "Review facts: what each one means".
- **So are the lines each symbol is on** — `Walkthrough.symbolRanges` has
  one entry per changed and context symbol, each with every run of lines on
  both sides, because overloads and accessors are written in several places
  and a template's file is not its class's. See DECISIONS.md, "Symbol
  ranges: the lines each symbol is on".
- **File text is beside the Walkthrough, never in it** — `ReviewPackage`
  holds the Walkthrough, the text of the files its symbols are in and the
  diffs of the files set aside, so `analyze --json` holds no more code than
  its hunks. A file it can't show is listed with a `LeftOutReason`. See DECISIONS.md,
  "Review package: the Walkthrough with its code".
- **A symbol shared across stories renders once** — `Story.steps` is
  `StoryStep[]`, a union of `{ type: 'full', step }` and
  `{ type: 'shared-ref', symbol, renderedInStoryIndex }`, each with its
  `depth` in the story and the unchanged symbols it is reached `via`. See
  DECISIONS.md, "Shared-symbol ownership", for which story shows it in
  full.

## Testing

Fixture repos (`fixtures/*`, documented in `fixtures/README.md`) are
plain `base/`/`head/` source pairs with no committed git history.
`packages/core/test/helpers/build-fixture-repo.ts` builds a throwaway git
repo from one at test time (`git init`, commit `base/`, commit `head/`),
so pipeline tests exercise the real `resolveRevisions` worktree logic
rather than a mock. Its commit identity and dates are fixed, so a fixture
always gets the same commit hashes.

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

The page is tested at three levels. Its model and components run in Vitest
(jsdom for `*.test.tsx`, and for a test that asks for it in its first
line), on ubuntu and windows like every other test. The
server, the `view` command and the built page are tested in Node against
real sockets, and `built-page.test.ts` reads the real `dist/page`, so it
too needs a build first.

CI splits all Vitest files, of every package, into shards, which
`vitest.shards.ts` fills by how long each file takes (DECISIONS.md, "CI runs
the tests in shards of equal length"). On a pull request into `main` they hold only
the tests of the packages that the change can affect, by the rules in
`vitest.affected.ts` (DECISIONS.md, "A pull request runs the tests it can
affect").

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

## Conventional choices made without a dedicated discussion

Per the brief's instruction to pick the conventional option and note it
here:

- **Module layout**: one file per pipeline stage, one file per data-model
  concept, barrel `index.ts` per directory. No "god file." Pure,
  dependency-free helpers shared by several stages (no ts-morph, no core
  types) live one per file in `packages/core/src/util/`, which is not
  re-exported from the package root.
- **ESM throughout** (`"type": "module"`), `NodeNext` module resolution,
  explicit `.js` extensions on relative imports (required by `NodeNext`
  even though the source files are `.ts`).
- **`noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`** enabled
  in `tsconfig.base.json` — stricter than default `strict: true`, costs a
  little extra care at optional-field boundaries (see the
  `resolveRevisions` wrapper for the pattern: spread a key in only when
  the optional value is defined, never assign `undefined` to it
  directly) but catches real bugs in a tool whose entire value
  proposition is correctness.
- **Project references** (`tsconfig.json` `references`) wire up build
  order between packages (`vcs-git` before `core` before `cli`) so
  `tsc -b` at the root builds everything in dependency order.

## Everything else

Anything not covered above and not yet decided is an open design
question — see `docs/ROADMAP.md`'s "Open design questions" and
`docs/DECISIONS.md`, the index of the decision records.
