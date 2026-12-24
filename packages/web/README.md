# @diffthread/web

The page that `diffthread view` serves: a React app built with Vite to
plain static files. It is private and never published on its own. The
CLI's build copies the built page into the `diffthread` package, which
serves it from the reviewer's machine (see `docs/ARCHITECTURE.md`, "The
page and the local server").

Today it has an overview of the change, a map of its stories or folders with
the code of each piece beside it, its gaps, and what was set aside. A path can be
followed through the map and the code, and code can be marked as reviewed
and opened in the reviewer's editor. More comes with the later stories of the
M2 epic, [EP-002](https://github.com/arvanter/diff-thread/issues/44).

## Where things are

- `src/review-host.ts` is the interface the page gets its data through, and
  `src/local-host.ts` the one implementation: `diffthread view`'s server.
  `src/editor.ts` is what the page knows of the reviewer's editor.
- `src/model/` turns a review package into what the page shows. Plain
  functions, no React.
- `src/app.tsx` loads and handles failures, `src/review-page.tsx` holds the
  sections, and each section has a file of its own. What the reviewer chose or
  marked is in `src/page-memory.ts`.
- `src/map/` is the map section. `card-text.ts`, `layout.ts`, `map-state.ts`,
  `path-on-map.ts` and `view.ts` are plain functions; the components only draw
  what these say (see `docs/DECISIONS.md`, "The map of the stories" and
  "Following a path"). `folder-text.ts`, `folder-layout.ts` and
  `path-on-folders.ts` are those of the map by folder (see "The map by
  folder").
- `src/code/` shows code: `code-panel.tsx` beside the map, and
  `listed-code.tsx` in the gaps and set-aside sections. Both draw a
  `CodeView`. `shown-rows.ts`, `table-rows.ts`, `line-text.ts` and
  `panel-state.ts` are plain functions (see `docs/DECISIONS.md`, "The code
  panel").
- `src/words.ts` holds what the page calls each kind of fact, gap and
  set-aside file.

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

## Rules for page code

- **Reviewed code is only ever text.** Lint bans every way of rendering
  raw HTML in `src/` (see `docs/DECISIONS.md`, "Local server for
  `diffthread view`").
- **Reviewed text goes through `SourceText`,** or `visible()` in a label:
  every name, path, ref, message and text of a gap. It writes out the
  characters that hide or reorder text (see `docs/DECISIONS.md`, "How the
  page shows reviewed text"). A line of code goes through `segmentsOf()`
  instead, which keeps its tabs and sets apart what it writes out. A new
  place that shows some gets a field in `test/hostile-text.test.tsx`.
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
- **The page keeps the reader's place in code itself** (`code-place.ts`). The
  browser guesses the height of long code it hasn't drawn, so anything that
  scrolls there goes through that file. Only `panel-focus.ts` measures too, to
  give the focus to something in sight.
- **`react-compiler-runtime` is React's own:** React Flow asks for that
  package, which only passes on what React 19 has itself, so
  `vite.config.js` points it at `react/compiler-runtime`.
- Components are `const` arrow functions: the naming rule allows
  PascalCase for variables, not for functions.
