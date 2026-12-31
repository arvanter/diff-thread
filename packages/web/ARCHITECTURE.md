# Architecture of `@diffthread/web`

## Where things are

`src/main.tsx` starts the page. Every other file in `src/` is in the folder
of what it belongs to:

- `src/app/` is the frame of the page. `app.tsx` loads and handles failures,
  `review-page.tsx` holds the sections, and `section.ts` says which one is
  open. What the reviewer chose or marked is in `page-memory.ts`. The icon is
  here too, and `styles.css`: the styles of the whole page, and of every part
  that has no style file of its own yet.
- `src/host/` is the page's way to its data and to the editor.
  `review-host.ts` is the interface the page gets its data through, and
  `local-host.ts` the one implementation: `diffthread view`'s server.
  `editor.ts` is what the page knows of the reviewer's editor.
- `src/model/` turns a review package into what the page shows. Plain
  functions, no React.
- `src/overview/` is the overview section.
- `src/lists/` is the gaps section and the set-aside section.
- `src/map/` is the map section, and `pick/` there is what a pick adds to any map.
  `card-text.ts`, `layout.ts`, `map-state.ts`, `path-on-map.ts` and `view.ts` are
  plain functions; the components only draw what these say (see
  `docs/DECISIONS.md`, "The map of the stories" and
  "Following a path"). `folder-text.ts`, `folder-layout.ts` and
  `path-on-folders.ts` are those of the map by folder (see "The map by
  folder").
- `src/map/boxes/` is what only the map with boxes of files needs.
  `group-layout.ts` gives the whole map (see `docs/ARCHITECTURE.md`,
  "Inside the page"), and `groups-on-map.tsx` draws it: `group-box.tsx` and
  `file-button.tsx` a box and the files in it, and `box-line.tsx` a line.
  `pick-on-groups.ts` says what a pick shows on this map, and
  `lines-of-groups.tsx` draws the glow of a picked box and the lines in layers,
  one for each strength, with the light that moves over them, and has the places
  where a line can be pressed, between boxes and between files.
  `light-on-groups.ts` says what that light passes over.
  `nearest-spot.ts` says to which of them an arrow key goes. `line-stops.tsx` has
  the lines of a box or an opened file for the keyboard, and `line-text.ts` beside it their names.
  `group-legend.tsx` explains this map alone, and `lines-behind.tsx` lists
  the lines without a free way for the code panel. `lines-behind-button.tsx`
  is the button that opens this list: on the map, or among the tools where the
  panel opens below the map (`map/panel-below.ts`). `file-names.ts` and
  `group-text.ts` say how a file and a box are named, and `box-sizes.ts` how
  large a box is and where its files are in it (see
  `docs/designs/design-system.md`, "Sizes on the new map"). For an opened box,
  `opened-box.ts` places its files and the lines between them, `file-shapes.ts`
  the cards in a file, and `card-in-box.ts` says what a card shows.
  `open-layouts.ts` gives the map for any set of open boxes.
  `lines-in-box.tsx` draws those lines, and `files-in-box.tsx` the files with their
  cards: `opened-file.tsx` one file and `card-button.tsx` one card, both with
  `name-in-box.tsx` for their names. `box-button.tsx` is the button that opens and
  closes a box, `keys-on-groups.ts` what the arrow keys and Enter do, and
  `starts-open.ts` says whether a change is small enough to start with every box
  open. `readable-size.ts` has the zoom from which a text can be read.
- `src/code/` shows code: `code-panel.tsx` beside the map, and
  `listed-code.tsx` in the gaps and set-aside sections. Both draw a
  `CodeView`. `pieces-of-file.tsx` lists the pieces of a picked file in the
  panel, and knows nothing of the map. `shown-rows.ts`, `table-rows.ts`, `line-text.ts` and
  `panel-state.ts` are plain functions (see `docs/DECISIONS.md`, "The code
  panel").
- `src/ui/` holds small components and helpers that several folders use, such
  as `dot.tsx`, and the shared components of the design system. A component with a
  style file of its own has it next to it, as `section-tabs.tsx` has
  `section-tabs.module.css` (see "How a shared component is written").
- `src/text/` is about words. `words.ts` holds what the page calls each kind
  of fact, gap and set-aside file, and `source-text.tsx` and `visible.ts` show
  text from the reviewed change safely.

### Where a new file goes

A component that `docs/designs/design-system.md` calls shared goes in `ui/`, also
when only one folder uses it so far. Any other new file goes in the first of these
that fits:

1. `app/` for the frame of the page: loading, failures, the header, which
   section is open, and the icon and styles of the whole page, but not the
   values they use. `page-memory.ts` there keeps the state of the page, but each
   part of that state is written in the folder it belongs to, as in
   `map/map-state.ts`. `host/` for the page's requests to the reviewer's machine:
   for its data, for the state of the files, and to open one in the editor.
2. `model/` for facts about the change, however they are drawn, and what helps
   to work them out, without React and without sentences for the reader. Also
   when only one folder uses them.
3. `map/` for what has a meaning only on the map. `code/` for what shows lines
   of code or belongs to the code panel. Both also when another folder uses it.
   Their state, plain functions and words go there too, such as for the size of
   a card or for which lines are open.
4. A section's own folder for what only that folder uses. The gaps and set-aside
   sections share `lists/`.
5. `text/` for words that several folders use, the page's own or reviewed text
   that has to be shown safely. `ui/` for everything else that several folders
   use, the values of the styles included.

A new test goes in the folder in `test/` with the name of the folder it tests.
For a test that presses and reads the page, that is the part it presses and
reads, or `test/app/` when it goes through the whole page. A test of a rule for
all page code, such as what it may import, stands directly in `test/`. What
tests share is in `test/helpers/`.

## From the package to what is shown

`model/` turns the package into a `Review`, what the page shows: each
story with its pieces, places, sizes and ties to other stories, the facts
by kind, the gaps by reason and the set-aside files by group. These are
plain functions without React. They count, group and look up. Seven things
they work out themselves: which changed lines of the set-aside files are in
no story and no group (`set-aside-files.ts`), how the cards of a story hang
together on the map (`story-tree.ts`), how the two sides of a file line up
(`code-rows.ts`), what is on a path (`paths.ts`), where a link leads through
code without a card (`links-past.ts`), which files belong together
(`file-groups.ts`), and how far away code is from a pick (`reach.ts`).

### Where the data comes from

The page gets its data through one interface, `ReviewHost`
(`host/review-host.ts`): `loadPackage()`, `lookAtFiles()`, which says what the
reviewer's own copies of the files are, and `openInEditor()`.
`host/local-host.ts` implements it for `diffthread view`, by requests to
addresses next to the page.

### The frame of the page

`app/app.tsx` loads the
package and shows one of two messages when that fails: nothing answers,
or the page can't show the answer. `app/review-page.tsx` holds the sections
(`overview/overview.tsx`, `map/map-section.tsx`, `lists/gaps-section.tsx`,
`lists/set-aside-section.tsx`); the open one is the address's hash, so links and
the browser's Back button work. The
names and explanations of every kind of fact, gap and set-aside file are in
`text/words.ts`.

### What the build makes

`packages/web` builds a static page with Vite and React: `index.html`,
one script, one stylesheet, an icon and `THIRD-PARTY-NOTICES.md`, the
licenses of the packages the script bundles. Every link in it is
relative.

## The map

### How the map is drawn

`map/` draws the map. Plain functions work out all of it, so the same
change gives the same map: `model/story-tree.ts` which cards and links each
story has, `card-text.ts` which lines of text a card shows and so its size,
`layout.ts` where each box, card and line stands, and `view.ts` where the
map is moved to. React Flow only moves and zooms the result (`map-view.tsx`,
`use-map-moves.ts`). What the reviewer chose, such as the open stories
(`map-state.ts`), is kept in `app/page-memory.ts`, which belongs to
`app/review-page.tsx`, so it lasts while another section is open. See
DECISIONS.md, "The map of the stories".

### When the map moves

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

### Sizes that the map counts with

The sizes of text and the spaces that these functions count with are in
`ui/values.ts`, and the styles have the same ones in `ui/values.css`. For one
list, a build step would have to write the styles, or the page to read its own
style file. So there are two: a unit test compares them, and a browser test
compares heights and places on the drawn map with what was counted.

### What the three maps share

For both maps, `model/links-past.ts` finds which code with
a card a link leads to through code without one, and whether only the old code
went there from that link. `path-ways.ts` picks the two cards or closed boxes for
such a line, and draws it once, as an old one only when all links between them are.
`drawn-map.ts` places the one of the three maps that the state asks for, and
`story-map.tsx` draws it, by `stories-on-map.tsx`, `folders-on-map.tsx` or
`boxes/groups-on-map.tsx`; what these share is in `both-maps.tsx`.

### The map by folder

The map can also be grouped by folder. `model/folders.ts` works out the
levels once for a change: at each level the folders with their cards, sizes,
warnings and links to other folders, and which card here stands for a card of
a story. It starts from `model/placed-code.ts`, which has each piece of code with
a card once, in reading order. `folder-text.ts` and `folder-layout.ts` do what
`box-text.ts` and `layout.ts` do for stories, and `path-on-folders.ts` what
`path-on-map.ts` does.

See
DECISIONS.md, "The map by folder".

## Boxes of files

### Which files belong together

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
[DS-001-map-layout](../../docs/designs/DS-001-map-layout.md), "Groups".

### Where everything stands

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

### Opened boxes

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

`app/page-memory.ts` keeps what `open-layouts.ts` worked out, so another section or
another way to group doesn't work it out again.

### Opening and closing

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

### What lies on what

`groups-on-map.tsx` draws the map: the lines below (`lines-of-groups.tsx`, each a
`box-line.tsx`), above them each box where it was placed (`group-box.tsx`) with its
files (`file-button.tsx`), and on top the words on the lines and the frames at the ends of
a line that stands out, under the mouse or with the focus. An opened box has on its own
ground first the glow of a picked file, then the lines between its files with their light
(`lines-in-box.tsx`) and the words on them, and above these the files with their cards
(`files-in-box.tsx`, `opened-file.tsx`, `card-button.tsx`). The glow of a picked card lies
in its file. A card is drawn again only when what it shows changes. So the function that it
calls with the focus stays the same one, and asks for the newest places only then.

### Keyboard and screen reader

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

### Pressing

A press on a card picks it and opens its code, and the map stays where it is. When the
panel closes, the focus goes back to the card, or to the title of its file while that is
what is picked.

A press on the title of a box picks
the box, and a press on a file picks the file and opens its code. A press on a line
picks the line and lists its links, or opens the only one; what takes that press lies
above the lines, and stays there when a pick puts a line in another layer. It is
narrow enough that a press right on a line is never for the one beside it, and it is cut
out where a box lies, so that no line is pressed through a box. A line between two files
of an opened box is pressed the same way, and the places for it are cut out where a file
lies, by a name that each box has for itself. Escape or a
press on the ground lets go. `group-legend.tsx` explains the marks of this map.

### Lines behind boxes

`lines-behind.tsx` makes the list of the lines without a free way, between boxes and then
between the files of opened ones, which the code panel
shows without knowing what is in it. Its button, `lines-behind-button.tsx`, stands on
the map: `map-and-panel.tsx` gives it a place there, and what `view.ts` brings
into sight ends above it. What stays where it is when the cards change may lie under it.
In a window under 880 pixels it is among the tools of `map-toolbar.tsx`: the panel
opens below the map there, and the lower edge of the map moves up for it.
`panel-below.ts` says which of the two it is. At any width its list opens without a
scroll of the page, unless its title would be out of sight. See
[DS-001-map-layout](../../docs/designs/DS-001-map-layout.md), "The numbers".

## What a pick shows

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
[DS-001-map-layout](../../docs/designs/DS-001-map-layout.md), "Something is picked".

### Following a path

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

### What a pick adds to a map

`map/pick/` has what a pick adds to any map, such as its glow (`glow.tsx`) or
the end of a line on what is lit (`line-end.tsx`), and how a line stands out
(`pointed-line.tsx`). The map with boxes of files shows
them. The components there only draw: the map says where each one stands, and puts it in
its layer. The glow comes first on its ground, and all that stands there has a
`position`, or the glow would lie above it.

### The light on a pick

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

### Words on the lines

On the map with boxes of files, words stand on the lines that are lit in full.
`map/pick/line-words.ts` says where. It uses plain
arithmetic, without a root or an angle, and stops after a number of tries and
never after a time, so every computer finds the same places. An opened box with such a
line has a search of its own, inside its frame, and all searches for a pick share that
number equally.

## The code panel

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

## Marks and the editor

What is reviewed is a set of pieces in `app/page-memory.ts`, so it lasts until
the page is loaded again; `model/reviewed.ts` marks and counts them.
`host/editor.ts` asks for the state of the files, again on coming back to the page
while one can't be opened, and hands it, with the way to open one, to the
button in the code panel, and `model/editor-target.ts`
says which file and line belong to a piece of code, or why there is none.
See DECISIONS.md, "Reviewed marks and opening the editor".

## Styles

The styles stand in three kinds of files. `ui/values.css` is the list of the
values, by name. `app/styles.css` has the rules for the whole page, and for
every part without a style file of its own. A component can have its styles in
a CSS Module next to it: a shared one in `ui/`, such as
`ui/section-tabs.module.css`, and one that belongs to the map alone in the
map's folder, such as `map/pick/glow.module.css`; Vite builds these into the
one style file of the page and gives their names another form, so they can't
meet the names of another file. A test compares the names in the styles with
those that the components give.

`src/ui/values.css` is the list of the page's values, by name: text and fonts,
spaces, corners, lines and dashes, times, strengths, the sizes of the glow of
a pick, sizes to press and of signs, and the colors, for light, dark and high
contrast. No other style file gives one of these names a value, and
`test/page-styles.test.ts` checks it. What each is for stands in
`docs/designs/design-system.md`.

### How a shared component is written

Its styles are a CSS Module: a file whose names belong to one component. The
build gives them other names, so two components can't get in each other's way.
`src/ui/section-tabs.tsx` is an example.

- **The component and its module have the same name and stand side by side:** a
  shared one in `src/ui/`, and one that belongs to the map alone in the map's
  folder, as `box-line.tsx` in `src/map/boxes/`. A family shares one file, such as
  a button and the group it stands in. No other file imports the module, and the
  component imports it last, after all other files. The styles of what holds a
  component then come after its own.
- **An element that needs a look has one style name.** Its kinds and states are
  attributes: those for a screen reader, such as `aria-current`, and otherwise
  `data-` ones. A test finds the state by them too.
- **Each rule of a module names a style of it.** One for `summary` alone would
  count for the whole page.
- **A style name is written out:** `styles.tab`, and not `styles[kind]` or a name
  that is put together.
- **No style name comes from outside,** so no component is given a `className`.
  What holds it says where it stands, with a rule that names an element, a role or
  an attribute, or with a `style` that only sets a place and a size. The few that
  set more are listed in `test/helpers/component-looks.ts`, each with its reason.
- **A module never uses the name of another module.** It can look at an attribute
  of what is around it, such as `data-is-dimmed="true"` on a card.
- **A state that wins stands after the one it wins over,** in the module. Which one
  wins is in the design system, under "More than one at once".
- **`app/styles.css` comes before all modules in the built page,** because
  `main.tsx` imports it before the components. Where a rule there and one of a
  module are equally strong, the module wins. A stronger rule there still wins, as
  `[data-open] h2 button` would over the plain name of a module.
- **The outline of what can be pressed belongs to the focus,** which is one rule
  for the whole page. A module that needs one there for a state sets it with
  `:not(:focus-visible)`. What shows links with a pick (`data-shows-links`) is the
  exception: `ui/frame.module.css` draws one outline inside its edge for a press,
  the focus and a pick. The title of a box has none, because its box shows it, and
  that of an opened file neither: `opened-file.module.css` lights the frame of that
  file alone.
  What can't be pressed, such as a chip, may have an
  outline (see "High contrast colors" in the design system).
- **No rule stands inside another one.** The checks of the styles don't read those,
  and say so.
- **Its test asks for its role, its name and its states.** How it looks is for the
  browser tests. A test may put a module's rules into the page to check which state
  wins. It compares names of values, not what is drawn.

`test/style-names.test.ts` also compares the names in the style files with those
that the components give:

- Each name in a module is taken by the component next to it, and each name that
  it takes is there. The page's own tests run without styles and don't notice a
  mistyped one.
- The same goes for `app/styles.css` and all components. So a rule that is left
  behind after a move fails, unless another part still gives all its names.
- Each `data-` and `aria-` attribute that a style asks for stands somewhere in the
  page's code, and so does its value. It doesn't see one that is on another part.
- The page's own code looks for no part by a name of a module, such as with
  `querySelector`: the built page has another name for it.
- What it lets pass stands in `STYLE_EXCEPTIONS` of `test/helpers/style-names.ts`,
  each with its reason. An exception that nothing needs any more fails.
- It doesn't see a style name in an object that is spread into a component, or one
  that is set with `setAttribute`.

## Rules for page code

- Lint helps to keep the map the same on every computer. In this folder, in
  `map/fit-text.ts` and `map/layout.ts`, and in five files of `model/` that groups
  and lines come from, it allows no clock, no chance, nothing that depends on a
  language and no sort without a comparator, and of `Math` only what every browser
  rounds the same. `eslint.config.js` names these files.
- **Reviewed code is only ever text.** Lint bans every way of rendering
  raw HTML in `src/` (see `docs/DECISIONS.md`, "Local server for
  `diffthread view`").
- **Reviewed text goes through `SourceText`,** or `visible()` in a label:
  every name, path, ref, message and text of a gap. It writes out the
  characters that hide or reorder text (see `docs/DECISIONS.md`, "How the
  page shows reviewed text"). A line of code goes through `segmentsOf()`
  instead, which keeps its tabs and sets apart what it writes out. A new
  place that shows some gets a field in `test/app/hostile-text.test.tsx`.
- **Everything comes from the local server.** No outside scripts, styles,
  fonts or images, and nothing inline: the server's content security
  policy blocks them, and `packages/cli/test/built-page.test.ts` checks the
  built page.
- **Core is imported only as `@diffthread/core/types`.** The rest of core
  needs Node. Lint checks it (see `docs/DECISIONS.md`, "The page imports
  only core's types").
- **Bundled packages need licenses we can ship under MIT.** Vite writes
  their licenses to `THIRD-PARTY-NOTICES.md`, and a test checks every
  bundled package is in it.
- **React Flow only moves and zooms the map.** It gets no nodes and no
  edges, and nothing on the map is measured in the browser.
- **Every size, color, line and time comes from the list** in `values.css`.
  - Pick one by what it is for, as `docs/designs/design-system.md` says it, and
    not by its number. When nothing fits, take the nearest one.
  - A new value needs a reason that a reader of the page would notice. "How to
    use it" in that file says where it has to be added.
  - A text size comes with its line and the size of code inside it:
    `font-size: var(--text-label)`, `line-height: var(--text-label-line)` and
    `--text-code: var(--text-caption)`.
  - `test/page-styles.test.ts` names each value in the styles that is on no list,
    and says which list to look in. Widths, heights and places that the content
    needs, such as the width of a card, stay plain numbers.
  - A component's code sets no look: only a width, a height or a place in its
    `style`, no `stroke` or `fill`, and no size in a text. The look is in its style
    file. The same test checks it.
  - The light on a pick is the one part with colors, lengths and strengths of its
    own, because nothing else may use them. They stand in
    `src/map/pick/light-values.ts`, and `moving-light.tsx` hands them to its styles
    by names that begin with `--light-`.
  - The few values that have to differ stand in `test/helpers/listed-values.ts`,
    and those of components in `test/helpers/component-looks.ts`, each with its
    reason.
  - The test doesn't see whether a name fits what it is used for, or a button
    that is lower than the sizes to press. A person has to look at that.
- **A size that the map counts with is a sum of the names in `values.ts`** when
  it follows from a text or a space. A changed value changes there and in
  `values.css`. Where the styles draw such a size with a plain number,
  `packages/cli/test/e2e/view-sizes.e2e.ts` compares heights and places, and the
  room at the sides of a card. Which sizes stay plain numbers is in
  `docs/designs/design-system.md`, "Sizes that are no values".
- **A color is only used for what it was measured for.** `test/contrast.test.ts`
  measures the pairs that the design system allows, and every color and strength
  is in one of them. `test/color-jobs.test.ts` checks that words, frames and
  lines only have colors measured for that. These two don't see:
  - which ground a word stands on when another rule fills it. On the real page,
    axe measures words in light and dark, and
    `packages/cli/test/e2e/view-colors.e2e.ts` in high contrast. That file also
    measures the frames of what can be pressed;
  - a mark that is drawn as a ground, such as a dot, because a ground may have
    any color of the list;
  - `line` on an outline or an underline, where it is too faint, and a strength
    on words. Neither is allowed.
- **A test finds a part of the page by what it is,** and never by the name of
  its style: by its role and name, by its words or by a data attribute. Inside
  such a part, where something stands tells it too.
  - `test/helpers/parts.ts` has the selectors for the parts that the page shares,
    for the tests here and for the browser tests in `packages/cli/test/e2e`. A
    part that isn't there is found by its role and name.
  - `test/finders.test.ts` reads all these tests, and names each place that looks
    for a style or asks which styles something has.
  - What may still be found that way stands in `test/helpers/style-names.ts`: the
    names of parts that aren't in `parts.ts`, and a few others, each with its
    reason. A name whose style moves to a CSS Module has to leave the list.
  - The test doesn't see a selector that is put together from pieces, or a name
    that has no style.
- **The page keeps the reader's place in code itself** (`code-place.ts`). The
  browser guesses the height of long code it hasn't drawn, so anything that
  scrolls there goes through that file. Only `panel-focus.ts` measures too, to
  give the focus to something in sight.
- **`react-compiler-runtime` is React's own:** React Flow asks for that
  package, which only passes on what React 19 has itself, so
  `vite.config.js` points it at `react/compiler-runtime`.
- Components are `const` arrow functions: the naming rule allows
  PascalCase for variables, not for functions.

## Written twice: here and in the CLI

Three display rules are written twice, in `model/` and in the CLI's text
output: the place that names a piece of code, the stories that hold the
rest of a set-aside file, and the code a test file tests. The page can't
import the CLI, and core's types hold no display rules. A test compares the
two over every fixture. The words of the answers about the editor are written
twice too, in `host/review-host.ts` and in the command's `files-to-open.ts` and
`editor-requests.ts`; a test compares those as well.

## Testing

The page is tested at three levels. Its model and components run in Vitest
(jsdom for `*.test.tsx`, and for a test that asks for it in its first
line), on ubuntu and windows like every other test.
