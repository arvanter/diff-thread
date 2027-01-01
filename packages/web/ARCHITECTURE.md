# Architecture of `@diffthread/web`

How the page of `diffthread view` works inside, and why: its folders, the map, the code
panel, its styles, the rules for its code and its tests. What the page is and how to
build it is in [the readme](README.md), and how this package works together with the
others in [the overview](../../docs/ARCHITECTURE.md).

## Where things are

`src/main.tsx` starts the page. Every other file in `src/` is in the folder of what it
belongs to:

- `src/app/` is the frame of the page: loading, failures, the sections, and the styles
  of the whole page. What the reviewer chose or marked is in `page-memory.ts`.
- `src/host/` is the page's way to its data and to the editor.
- `src/model/` turns a review package into what the page shows.
- `src/overview/` is the overview section, and `src/lists/` the gaps section and the
  set-aside section.
- `src/map/` is the map section. Plain functions work out the map, and the components
  only draw what these say. `src/map/pick/` is what a pick adds to any map.
- `src/map/boxes/` is what only the map with boxes of files needs. Start at
  `group-layout.ts`, which gives the whole map, and `groups-on-map.tsx`, which draws it.
  `readable-size.ts` has the 60 % below which a text on the map can't be read.
- `src/map/movement/` shows boxes, files, cards and the map itself going to their new
  places. Start at `movement-layer.tsx`; `mover.ts` has the one loop behind it.
- `src/code/` shows code: `code-panel.tsx` beside the map, and `listed-code.tsx` in the
  gaps and set-aside sections. Both draw a `CodeView`. `pieces-of-file.tsx` lists the
  pieces of a picked file in the panel, and knows nothing of the map.
- `src/ui/` holds the shared components of the design system, small components and helpers
  that several folders use, and the list of the page's values.
- `src/text/` is about words. `words.ts` holds what the page calls each kind of fact,
  gap and set-aside file and how it explains it, and `source-text.tsx` and `visible.ts`
  show text from the reviewed change safely.

### Where a new file goes

A component that `docs/designs/design-system.md` calls shared goes in `ui/`, also when
only one folder uses it so far. Any other new file goes in the first of these that fits:

1. `app/` for the frame of the page: loading, failures, the header, which section is
   open, and the icon and styles of the whole page, but not the values they use.
   `page-memory.ts` there keeps the state of the page, but each part of that state is
   written in the folder it belongs to. `host/` for the page's requests to the
   reviewer's machine.
2. `model/` for facts about the change, however they are drawn, and what helps to work
   them out, without React and without sentences for the reader. Also when only one
   folder uses them.
3. `map/` for what has a meaning only on the map. `code/` for what shows lines of code
   or belongs to the code panel. Both also when another folder uses it. Their state,
   plain functions and words go there too.
4. A section's own folder for what only that folder uses. The gaps and set-aside
   sections share `lists/`.
5. `text/` for words that several folders use, the page's own or reviewed text that has
   to be shown safely. `ui/` for everything else that several folders use, the values of
   the styles included.

A new test goes in the folder in `test/` with the name of the folder it tests. For a
test that presses and reads the page, that is the part it presses and reads, or
`test/app/` when it goes through the whole page. A test of a rule for all page code
stands directly in `test/`. What tests share is in `test/helpers/`.

## From the package to what is shown

`model/` turns the package into a `Review`, what the page shows: plain functions without
React. They count, group and look up. What the package doesn't say they work out
themselves: which changed lines of the set-aside files are in no story and no group, how
the cards of a story hang together on the map, how the two sides of a file line up, what
is on a path, where a link leads through code without a card, which files belong
together, and how far away code is from a pick.

### Where the data comes from

The page gets its data through one interface, `ReviewHost`
(`host/review-host.ts`): `loadPackage()`, `lookAtFiles()`, which says what the
reviewer's own copies of the files are, and `openInEditor()`.
`host/local-host.ts` implements it for `diffthread view`, by requests to
addresses next to the page.

### The frame of the page

`app/app.tsx` loads the package, or says why it can't. `app/review-page.tsx` holds the
sections. The open one is the address's hash, so links and the browser's Back button
work.

### What the build makes

`packages/web` builds a static page with Vite and React: `index.html`,
one script, one stylesheet, an icon and `THIRD-PARTY-NOTICES.md`, the
licenses of the packages the script bundles. Every link in it is
relative.

## The map

### How the map is drawn

Plain functions work out all of the map, so the same change gives the same map: which
cards and links there are, which lines of text a card shows and so its size, where each
box, card and line stands (`layout.ts`), and where the map is moved to (`view.ts`).
React Flow only moves and zooms the result.

What the reviewer chose, such as the open stories, is kept in `app/page-memory.ts`,
which belongs to `app/review-page.tsx`, so it lasts while another section is open. See
DECISIONS.md, "The map of the stories".

### When the map moves

The map stays where it is for what is all in sight already. `view.ts` is told how much of
the map is below the window of the browser, so in sight means that the reader can see it.
What isn't gets 24 pixels to spare. When the map has to move, `view.ts` has these ways:

- **`bringIntoView`** is for what the reader goes to, with Tab, an arrow key or from
  another section. Below 60 % it also makes the map larger, so that it can be read.
- **`moveIntoView`** is for what the map only follows, such as the card or the file
  whose code is open, or the box further to the right of a line whose links are listed.
- **`moveToMiddle`** is for going on, with "Next" and the arrows beside it: DECISIONS.md, "'Previous' and
  'Next' bring a card into the middle".
- **`followEdge`** is for an edge of the map that is dragged. It moves the map only as far
  as something is cut off, because free room would make it jump there. It gives free room
  too when more is cut off at once than `SMALL_CUT`, which is a little more than one step
  of an arrow key on that edge.

Whether the map gets there at once or slides is decided in `use-map-moves.ts`. It slides
to the next card, for a link, for "Back", for a row of the reading order, and for what the
opening code panel would cover. **What gets the focus by key
comes into sight at once,** because the browser scrolls the page to a focus that is out of
sight. Closing the code panel moves nothing.

**The place where the map comes to rest has one answer,** `restingPlace` of the mover: the
end of a slide that runs, or else where the map is. Whoever works out a next place asks for
that and not for the place on the screen, or two quick steps would end somewhere else than
two slow ones. A press on the map, a drag, a scroll, a zoom and an arrow key stop a slide
where it is.

On the map with boxes of files a spot is a box, a file in it or a card in that, and
`view.ts` finds it at the smallest of them that the map shows: at the card, else at its
file, else at the title of its box. The title of what is opened can be wider than the
window, so with the focus only the name in it is brought into sight.

When the places change and nothing is picked, `placeAfter` keeps one spot where it is on
the screen. On the map with boxes of files that is the file nearest to the middle, or in
an opened box the title of a file or a card. Those all in sight go first, and among them
one whose box has a line goes before one without: a box without a line may stand
elsewhere with the other cards. When the map then ends beside empty space, although more
of it could be in sight, it slides back. A map that stood that way before stays.

### Sizes that the map counts with

The sizes of text and the spaces that these functions count with are in `ui/values.ts`,
and the styles have the same ones in `ui/values.css`. For one list, a build step would
have to write the styles, or the page to read its own style file. So there are two:
`test/values.test.ts` compares them, and a browser test compares heights and places on
the drawn map with what was counted.

### What the three maps share

`drawn-map.ts` places the one of the three maps that the state asks for, and
`story-map.tsx` draws it. What the three drawings share is in `both-maps.tsx`. The page
opens with the boxes of files. Only the overview leads to the map by story, and nothing to
the map by folder. Tests go there through the state (`goToFolders`, `goToMap`).

For the maps by story and by folder, `model/links-past.ts` finds which code with a card
a link leads to through code without one, and `path-ways.ts` picks the two cards or
closed boxes for such a line.

### The map by folder

`model/folders.ts` works out the levels of folders once for a change. It starts from
`model/placed-code.ts`, which has each piece of code with a card once, in reading order.
`folder-text.ts`, `folder-layout.ts` and `path-on-folders.ts` do for folders what
`box-text.ts`, `layout.ts` and `path-on-map.ts` do for stories. See DECISIONS.md, "The
map by folder".

## Boxes of files

### Which files belong together

`model/file-groups.ts` sorts the files into groups that mostly use each other. How they
are made and named is in [DS-001-map-layout](../../docs/designs/DS-001-map-layout.md),
"Groups". `model/card-links.ts` has the links between each two cards, and
`model/group-links.ts` those between each two groups, and between each two files of one
group. All of this starts from `placed-code.ts` and `links-past.ts` too.

All of them count in whole numbers, and every order of groups, files and links ends with
the reading order, so the order in which cards and links come in changes nothing.

A line opens the direct link of the code, or else the first one of a way through code
without a card.

### Where everything stands

`group-layout.ts` puts the map together, from the groups and their links to the place of
each box and file and the points of each line. It keeps a compact and a detailed map,
and the detailed one takes the columns of the compact one.

The boxes that have a line stand in columns (`linked-boxes.ts`), and each line looks for
a free way in a lane of its own (`box-lines.ts`). The steps of the search and all its
numbers are in [DS-001-map-layout](../../docs/designs/DS-001-map-layout.md), "The
numbers", and how large a box is in [the design
system](../../docs/designs/design-system.md#sizes-on-the-new-map).

A slower computer gets the same map, because the limits count what was looked at and not
time, and no place is measured in the browser. The one thing that can differ, a character
that an older browser doesn't know, is in the design of the map, "Places". Weights come
from halving and adding 1, and places are whole numbers, so no sum depends on the order
of the links.

`room-for-words.ts` comes last: once the boxes have their places and their lines, it moves
columns apart where the words on a line need it. `map/pick/line-words.ts` says how long
they are and also places them, so the two can't drift apart: longer words move boxes.

### Opened boxes

`opened-box.ts` places the inside of a box with its files opened, by the same search as
the map, and `open-layouts.ts` gives the map for any set of open boxes. A search of its
own for each set could put every box elsewhere, so all of them keep what the closed map
has. What that is, is in [DS-001-map-layout](../../docs/designs/DS-001-map-layout.md),
"An opened box". The map never depends on what was open before.

`open-layouts.ts` keeps the closed maps, the inside of each box that was opened, and the
last 20 maps, so the same question brings the same object.
`app/page-memory.ts` holds it, so another section or another way to group doesn't work
it out again.

### Opening and closing

Which boxes are open is part of the map's state, so it lasts with other cards, with the
panel open and in another section. Which are open at the start is asked in the
reviewer's window, once: the first time, `RoomForBoxes` stands in the place of the map,
measures its room before anything is painted, and writes the answer into the state. **The
map is drawn only after that.** A map with the old answer would otherwise be seen moving,
and leave its place and the height of its legend behind. Whether a change is small, which
decides its columns, is asked in a fixed room instead, so that places never depend on the
window. Both questions are in `starts-open.ts`, and the rules in
[DS-001-map-layout](../../docs/designs/DS-001-map-layout.md), "How it works in detail".

What stays in its place when a box opens or closes: DECISIONS.md, "A box that opens
keeps its title in place". The map slides only for the keyboard: when the file that was
used is out of sight, or neither the name in the title nor the button is in sight.

### How it is seen moving

When the map gets another `layout`, whatever the reason, the real map is at its new places
at once, but unseen. `movement-layer.tsx` lies above it and carries copies from the old
places to the new ones. So the keyboard and a screen reader have the new map from the
first moment, and what closes can still be seen going.

- **`pieces.ts` says where each piece is on the way,** from the two layouts and never from
  the page. It moves edges and not middles, so a corner that is the same before and after
  stays to the pixel.
- **The layer is a class,** because only `getSnapshotBeforeUpdate` sees the page right
  before React changes it, and the look of before has to be copied then.
- **The copies are made with `cloneNode`** (`copies.ts`). They lose their `id`, or the focus
  would go to the first of two, and stand in parents with the same classes, from which
  dimmed and lit things have their look. The light isn't copied, because a copy would show
  all of it at once. A new sign on a box or a file has to look right in a copy too.
- **The real map is hidden by `opacity` alone.** With `display` or `visibility` it would
  lose the focus.
- **One loop moves all of it,** the map too (`mover.ts`), so it is always known whether
  something moves and where it ends. A picture that comes late counts as a short one: on a
  slow computer a movement takes longer, and never leaps.
- **Another change on the way** goes on from where each piece is seen. When the real map
  gets another place below a movement, the pieces get new goals. The old movement has to
  stop listening before that, or each new place starts it over and over.
- **The reviewer who moves the map ends it,** also with a scroll that goes on already. A
  press on something whose new place is out of sight brings that into sight.
- **There is no movement** with less motion, on a page that isn't in sight and in a
  test without sizes. High contrast colors don't stop it, though they stop the light.

### What lies on what

`groups-on-map.tsx` draws the map from the bottom up: the lines, the boxes with their
files, and on top the words on the lines and the frames at the ends of a line that
stands out, under the mouse or with the focus. An opened box has on its own ground first
the glow of a picked file, then the lines between its files with their light and the
words on them, and above these the files with their cards. The glow of a picked card
lies in its file. The copies of a movement lie above all of that and below the zoom
buttons.

A card is drawn again only when what it shows changes. So the function that it calls
with the focus stays the same one, and asks for the newest places only then.

### Keyboard and screen reader

`nearest-spot.ts` says where an arrow key goes from the box, file or card with the
focus. It measures from edge to edge and counts the room to the side twice, so what is
straight ahead wins over what is nearer but further to the side. A box or an opened file
counts as its title, because what is in it fills the rest.

`line-stops.tsx` gives each box and each opened file one unseen button for each of its
lines, after its files or its cards. Each button stands where its line meets the box or
file, for a screen reader. The map takes that place from the layout when it moves for
the focus. The lines of one box, or of one opened file, are one stop for Tab, and the
arrow keys go between them. What else the keys do, also what isn't built yet, is in
[DS-001-map-layout](../../docs/designs/DS-001-map-layout.md), "How it works in detail".

### Pressing

What each press opens is in
[DS-001-map-layout](../../docs/designs/DS-001-map-layout.md), "How it works in detail".
A press on the ground lets go of the pick. After a press on a card the map stays where it
is, and when the panel closes, the focus goes back to the card, or to the title of its
file while that is what is picked.

What takes the press on a line lies above the lines, and stays there when a pick puts a
line in another layer. It is narrow enough that a press right on a line is never for the
one beside it, and it is cut out where a box lies, so that no line is pressed through a
box. For a line between two files of an opened box it is cut out where a file lies, by a
name that each box has for itself.

**While something moves,** the real map is somewhere else than what is seen. So the frame of
the map takes a press of the mouse first (`map/movement/presses-on-the-way.ts`), looks up
what is seen under the pointer, and hands the press on to that. A second press on the spot
that began the movement turns it around. Enter, Space and a press that was handed on have
no place, and go straight to the real element. When nothing moves,
`ui/second-press.ts` swallows the second half of a double click.

### Lines behind boxes

`lines-behind.tsx` makes the list of the lines without a free way, which the code panel
shows without knowing what is in it. Its button stands on the map, and what `view.ts`
brings into sight ends above it. What stays where it is when the cards change may lie
under it. In a window under 880 pixels the button is among the tools: the panel opens
below the map there, and the lower edge of the map moves up for it. `panel-below.ts`
says which of the two it is. See
[DS-001-map-layout](../../docs/designs/DS-001-map-layout.md), "Lines".

## What a pick shows

What a pick shows on the map with boxes of files goes from card to card.
`model/reach.ts` says for each card in which direction it is linked with the pick, also
through code without a card, and how many steps away. `map/boxes/pick-on-groups.ts` is
the one place that decides what this map shows of a pick: the look of each box, file,
card and line, the words on the lines, and what the bar says. A story, a circle or the
links between two folders show nothing here.

- **The line for a picked line or link is found by the links it stands for**
  (`map/boxes/lit-groups.ts`), because two files of one box can both hold an end of the
  picked links without a line of them between.
- **A line that stands out is drawn a second time,** above the others:
  `lines-of-groups.tsx` draws the lines in one layer for each strength, and a line can't
  be stronger than its layer. It keeps by itself which line is under the mouse or has
  the focus, so that no box and no other line is drawn again. An opened box does the
  same for the lines between its files.
- **The words for a pick never say zero** (`map/pick/pick-text.ts`), because a use that
  couldn't be followed may be behind it. `model/pick-counts.ts` says of each number
  whether there may be more.

The maps by story and by folder use `model/paths.ts` instead. The map by story will go
on doing so: a path also holds code without a card, and says nothing about direction or
distance. What is lit, and how strongly:
[DS-001-map-layout](../../docs/designs/DS-001-map-layout.md), "Something is picked".

### Following a path

What the reviewer follows, such as a story, a piece of code, a link or a box of files,
is one value in the map's state. `model/code-links.ts` and `model/connections.ts` make
the one list of links, each with its places, that the panel's lists and the paths share,
and in which a line of the map is looked up. `model/paths.ts` says which code and links
are on a path, and `map/path-on-map.ts` finds the cards and lines for it. See
DECISIONS.md, "Following a path".

### What a pick adds to a map

`map/pick/` has what a pick adds to any map, such as its glow or the end of a line on
what is lit. The map with boxes of files shows them. The components there only draw: the
map says where each one stands, and puts it in its layer. The glow comes first on its
ground, and all that stands there has a `position`, or the glow would lie above it.

### The light on a pick

The light that passes over a pick is in `map/pick/` too. `light-times.ts` works out once
when each part of it moves, from the places of the pick and its lines and from the zoom,
and reads no clock. `moving-light.tsx` draws it in three layers, and the map hands all
three the same start. Each shape has one animation of the browser that repeats with the
length of a round, so nothing counts time while the light runs.

`light-of-pick.ts` says whether there is a light, and gives it its start. It starts anew
for another pick, for another kind of card, and when it is switched on. While the map is
moved it goes on. A zoom puts it out until the map rests, and then a new round starts,
because its speed is one of the screen. It rests while boxes move, too, which it hears from
the mover. `useRestingZoom` tells the two apart by the zoom
of each step: React Flow says 150 ms late that a move is over, so the end of an earlier
move doesn't count while a zoom goes on.

All places count from the corner of the map, so that the times are right. Only the path
of a line in an opened box counts from the corner of that box, as the line itself does.
Each opened box draws its own light, with the start that all of them share.

What the light passes over, how fast, and who sees none: [the design
system](../../docs/designs/design-system.md#the-light-on-a-pick).

### Words on the lines

On the map with boxes of files, words stand on the lines that are lit in full.
`map/pick/line-words.ts` says where. It uses plain arithmetic, without a root or an
angle, and stops after a number of tries and never after a time, so every computer finds
the same places. An opened box with such a line has a search of its own, inside its
frame, and all searches for a pick share that number equally.

## The code panel

`code/` shows code: beside the map in the code panel, and in the lists of the gaps and
set-aside sections. Here too plain functions decide what is shown, in `model/` and in
`code/`.

The panel's state (`panel-state.ts`) is kept next to the map's. It holds the trail of
opened code, with the file that it was opened with, or that the list of the map is open,
and which button gets the focus when it closes. Below the trail can lie a line between
two boxes, or two files of one, so that the way back from the code of its links leads
there. A line that the keyboard opened keeps the box where that was, and gets the focus
there when the panel closes.

The panel and the map meet in `panel-actions.ts`, where opening code also picks it, or
the file or the line that was pressed, and moves the map to its card, and in
`map/map-and-panel.tsx`, which gives each its room. `code-place.ts` keeps what is read
where it is on the screen. See DECISIONS.md, "The code panel".

The panel never scrolls itself, so that the bar at its bottom and the list of the pieces
of a file stay where they are. In a high window the code scrolls, and in a low one the
head with it. Both stand before the code in the page, so that the keyboard doesn't go
through all of the code to get there.

## Marks and the editor

What is reviewed is a set of pieces in `app/page-memory.ts`, so it lasts until the page
is loaded again. `host/editor.ts` asks for the state of the reviewer's files, and again
on coming back to the page while one can't be opened. `model/editor-target.ts` says
which file and line belong to a piece of code, or why there is none. See DECISIONS.md,
"Reviewed marks and opening the editor".

**The squares of a closed file** have one function for their places, `boxes/squares.ts`.
The size of the file, the drawing, the glow and the light all use it. It gets the number
of changed cards and never a mark, so a mark can't change the layout.

**A check box on the map** stands beside the button of its card or file and not in it,
because a button can't hold another one. So a press on it must not reach the map, and what
moves as a copy while a box opens needs its check box copied with it.

**Going on** is worked out in `code/going-on.ts`, from what is picked or else from the code
that is open. `NextTools` draws its buttons above the map and in the code panel. They keep
the room of their longest words, so that the button stays under the pointer. See
DECISIONS.md, "One button marks and goes on".

## Styles

The styles stand in three kinds of files:

- **`ui/values.css` is the list of the page's values,** by name, for light, dark and
  high contrast. The dark ones stand there twice, as a style can't share them between a
  system that asks for them and a reviewer who chose them in "View" (`app/theme.ts`); a
  test keeps the two equal. No other style file gives one of these names a value, and
  `test/page-styles.test.ts` checks it. What each is for stands in [the design
  system](../../docs/designs/design-system.md).
- **`app/styles.css` has the rules for the whole page,** and for every part without a
  style file of its own.
- **A CSS Module next to a component has the styles of that component:** a shared one in
  `ui/`, and one that belongs to the map alone in the map's folder. Vite builds these
  into the one style file of the page and gives their names another form, so they can't
  meet the names of another file.

### How a shared component is written

Its styles are a CSS Module: a file whose names belong to one component. The build gives
them other names, so two components can't get in each other's way.
`src/ui/section-tabs.tsx` is an example.

- **The component and its module have the same name and stand side by side:** a shared
  one in `src/ui/`, and one that belongs to the map alone in the map's folder, as
  `box-line.tsx` in `src/map/boxes/`. A family shares one file, such as a button and the
  group it stands in. No other file imports the module, and the component imports it
  last, after all other files. The styles of what holds a component then come after its
  own.
- **An element that needs a look has one style name.** Its kinds and states are
  attributes: those for a screen reader, such as `aria-current`, and otherwise `data-`
  ones. A test finds the state by them too.
- **Each rule of a module names a style of it.** One for `summary` alone would count for
  the whole page.
- **A style name is written out:** `styles.tab`, and not `styles[kind]` or a name that
  is put together.
- **No style name comes from outside,** so no component is given a `className`. What
  holds it says where it stands, with a rule that names an element, a role or an
  attribute, or with a `style` that only sets a place and a size. The few that set more
  are listed in `test/helpers/component-looks.ts`, each with its reason.
- **A module never uses the name of another module.** It can look at an attribute of
  what is around it, such as `data-is-dimmed="true"` on a card.
- **A state that wins stands after the one it wins over,** in the module. Which one wins
  is in the design system, under "More than one at once".
- **`app/styles.css` comes before all modules in the built page,** because `main.tsx`
  imports it before the components. Where a rule there and one of a module are equally
  strong, the module wins. A stronger rule there still wins.
- **The outline of what can be pressed belongs to the focus,** which is one rule for the
  whole page. A module that needs one there for a state sets it with
  `:not(:focus-visible)`. What shows links with a pick (`data-shows-links`) is the
  exception: `ui/frame.module.css` draws one outline inside its edge for a press, the
  focus and a pick. The title of a box has none, because its box shows it, and that of
  an opened file neither, because its file shows it. What can't be pressed, such as a
  chip, may have an outline (see "High contrast colors" in the design system).
- **The page's own code looks for no part by a name of a module,** such as with
  `querySelector`: the built page has another name for it.
- **No rule stands inside another one.** The checks of the styles don't read those, and
  say so.
- **Its test asks for its role, its name and its states.** How it looks is for the
  browser tests. A test may put a module's rules into the page to check which state
  wins. It compares names of values, not what is drawn.

`test/style-names.test.ts` compares the names in the style files with those that the
components give, because the page's own tests run without styles and don't notice a
mistyped one. What it lets pass stands in `STYLE_EXCEPTIONS` of
`test/helpers/style-names.ts`, each with its reason. It doesn't see:

- a name in an object that is spread into a component, or one that is set with
  `setAttribute`;
- a `data-` or `aria-` attribute that a style asks for, and that is only on another
  part;
- a rule that is left behind in `app/styles.css` after a move, when another part still
  gives all its names.

## Rules for page code

- **Lint helps to keep the map the same on every computer.** In `src/map/boxes/`, in
  `map/fit-text.ts`, `map/layout.ts` and `map/pick/line-words.ts`, in `curve.ts` and
  `pieces.ts` of `map/movement/`, and in six files of `model/` that groups and lines come
  from, it allows no clock, no chance, nothing that depends on a language and
  no sort without a comparator, and of `Math` only what every browser rounds the same.
  `eslint.config.js` names these files.
- **Reviewed code is only ever text.** Lint bans every way of rendering raw HTML in
  `src/` (see `docs/DECISIONS.md`, "Local server for `diffthread view`").
- **Reviewed text goes through `SourceText`,** or `visible()` in a label: every name,
  path, ref, message and text of a gap. A line of code goes through `segmentsOf()`
  instead (see `docs/DECISIONS.md`, "How the page shows reviewed text" and "The code
  panel"). A new place that shows some gets a field in `test/app/hostile-text.test.tsx`.
- **Everything comes from the local server.** No outside scripts, styles, fonts or
  images, and nothing inline: the server's content security policy blocks them, and
  `packages/cli/test/built-page.test.ts` checks the built page.
- **Core is imported only as `@diffthread/core/types`.** The rest of core needs Node.
  Lint checks it (see `docs/DECISIONS.md`, "The page imports only core's types").
- **Bundled packages need licenses we can ship under MIT.** Vite writes their licenses
  to `THIRD-PARTY-NOTICES.md`, and a test checks every bundled package is in it.
- **React Flow only moves and zooms the map.** It gets no nodes and no edges, and no
  size or place on the map is measured in the browser. A slide is the mover's, because
  React Flow doesn't say when one of its own is stopped. Only the room around the map is
  measured: which boxes start open, what is in sight, and in a narrow window how much
  stands above it.
- **Every size, color, line and time comes from the list** in `values.css`.
  - Pick one by what it is for, as `docs/designs/design-system.md` says it, and not by
    its number. When nothing fits, take the nearest one.
  - A new value needs a reason that a reader of the page would notice. "How to use it"
    in that file says where it has to be added.
  - A text size comes with its line and the size of code inside it.
  - Widths, heights and places that the content needs, such as the width of a card, stay
    plain numbers.
  - A component's code sets no look: only a width, a height or a place in its `style`,
    no `stroke` or `fill`, and no size in a text. The look is in its style file.
  - The light on a pick is the one part with colors, lengths and strengths of its own,
    in `src/map/pick/light-values.ts`, because nothing else may use them.
  - The few values that have to differ stand in `test/helpers/listed-values.ts`, and
    those of components in `test/helpers/component-looks.ts`, each with its reason.
  - `test/page-styles.test.ts` checks that the styles use no other value, and that a
    component's code sets no look. It doesn't see whether a name fits what it is used
    for, or a button that is lower than the sizes to press. A person has to look at that.
- **A size that the map counts with is a sum of the names in `values.ts`** when it
  follows from a text or a space. A changed value changes there and in `values.css`.
  Where the styles draw such a size with a plain number,
  `packages/cli/test/e2e/view-sizes.e2e.ts` compares heights and places, and the room at
  the sides of a card. Which sizes stay plain numbers is in
  `docs/designs/design-system.md`, "Sizes that are no values".
- **A color is only used for what it was measured for.** `test/contrast.test.ts`
  measures the pairs that the design system allows, and `test/color-jobs.test.ts` checks
  that words, frames and lines only have colors measured for that. These two don't see:
  - which ground a word stands on when another rule fills it. On the real page, axe
    measures words in light and dark, and `packages/cli/test/e2e/view-colors.e2e.ts` in
    high contrast. That file also measures the frames of what can be pressed;
  - a mark that is drawn as a ground, such as a dot, because a ground may have any color
    of the list;
  - `line` on an outline or an underline, where it is too faint, and a strength on
    words. Neither is allowed.
- **A test finds a part of the page by what it is,** and never by the name of its style:
  by its role and name, by its words or by a data attribute. Inside such a part, where
  something stands tells it too.
  - `test/helpers/parts.ts` has the selectors for the parts that the page shares, for
    the tests here and for the browser tests in `packages/cli/test/e2e`. A part that
    isn't there is found by its role and name.
  - What may still be found by a style stands in `test/helpers/style-names.ts`: the
    names of parts that aren't in `parts.ts`, and a few others, each with its reason. A
    name whose style moves to a CSS Module has to leave the list.
  - `test/finders.test.ts` checks this. It doesn't see a selector that is put together
    from pieces, or a name that has no style.
- **The page keeps the reader's place in code itself** (`code-place.ts`). The browser
  guesses the height of long code it hasn't drawn, so anything that scrolls there goes
  through that file. Only `panel-focus.ts` measures too, to give the focus to something
  in sight.
- **`vite.config.js` points `react-compiler-runtime` at React itself** (see
  `docs/DECISIONS.md`, "The map of the stories").
- Components are `const` arrow functions: the naming rule allows PascalCase for
  variables, not for functions.

## Texts that the page and the CLI both have

The page can't import the CLI, so a few texts and rules are in both: how a piece of code
and a set-aside file are named, and the words of the answers about the editor. Tests
compare the two: `test/model/review.test.ts` with the printed text of every fixture, and
`packages/cli/test/view-server.test.ts` for the editor.

## Testing

The page's model and components are tested here in Vitest (jsdom for `*.test.tsx`, and
for a test that asks for it in its first line), on ubuntu and windows like every other
test. The tests of the local server, of the built page and in a real browser are in [the
document of the CLI](../cli/ARCHITECTURE.md#testing).
