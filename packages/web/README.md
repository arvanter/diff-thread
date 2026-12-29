# @diffthread/web

The page that `diffthread view` serves: a React app built with Vite to
plain static files. It is private and never published on its own. The
CLI's build copies the built page into the `diffthread` package, which
serves it from the reviewer's machine (see `docs/ARCHITECTURE.md`, "The
page and the local server").

Today it has an overview of the change, a map of its stories, its folders or
its boxes of files with the code of each piece beside it, its gaps, and what was
set aside. A path can be followed through the map and the code, and code can be marked as reviewed
and opened in the reviewer's editor. More comes with the later stories of the
M2 epic, [EP-002](https://github.com/arvanter/diff-thread/issues/44).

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
  Lint helps to keep the map the same on every computer. In this folder, in
  `map/fit-text.ts` and `map/layout.ts`, and in five files of `model/` that groups
  and lines come from, it allows no clock, no chance, nothing that depends on a
  language and no sort without a comparator, and of `Math` only what every browser
  rounds the same. `eslint.config.js` names these files.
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
- `src/ui/values.css` is the list of the page's values, by name: text and fonts,
  spaces, corners, lines and dashes, times, strengths, the sizes of the glow of
  a pick, sizes to press and of signs, and the colors, for light, dark and high
  contrast. No other style file gives one of these names a value, and
  `test/page-styles.test.ts` checks it. What each is for stands in
  `docs/designs/design-system.md`.
- `src/ui/values.ts` is the same for the TypeScript: those of the sizes that it
  counts with, by the same names. `test/values.test.ts` compares the two files.
- `src/text/` is about words. `words.ts` holds what the page calls each kind
  of fact, gap and set-aside file, and `source-text.tsx` and `visible.ts` show
  text from the reviewed change safely.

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

## Build and test

From the repository root:

```bash
pnpm build      # builds this page first, then copies it into packages/cli/dist/page
pnpm test       # includes this package's tests
pnpm test:e2e   # opens the packed CLI's page in Chromium (after pnpm build)
```

`pnpm test:e2e` needs Playwright's Chromium once per machine:
`pnpm --filter diffthread exec playwright install chromium`.

For this package alone: `pnpm --filter @diffthread/web build` (output in
`dist/`), `pnpm --filter @diffthread/web test` and
`pnpm --filter @diffthread/web typecheck`.

## How a shared component is written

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
