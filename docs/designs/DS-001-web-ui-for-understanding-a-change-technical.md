# Technical design: Web UI for understanding a change

**Design:** [DS-001 (#42)](https://github.com/arvanter/diff-thread/issues/42)
**Epic:** [EP-002 (#44)](https://github.com/arvanter/diff-thread/issues/44)
**Status:** `Signed Off`
**Signed off:** 2026-12-15, again on 2026-12-24 with TD4 and TD12 changed, on 2026-12-27 with TD12 changed, on 2026-12-28 with R17 changed, on 2026-12-30 with R2 and R6 changed, and on 2026-12-31 with TD12 changed
**Author:** Jj Van Stone (jjvanstone)
**Created:** 2026-12-15
**Updated:** 2027-01-01

---

## Problem and why

AI tools write code faster than people can understand it, so engineers end up judging risky changes that nobody has fully read. A raw diff in file order makes that slow and easy to wave through. DiffThread already works out a logical reading order, which read naturally on six real changes (DT-008 (#38)), but its only readable output is dense terminal text. Without a better view, bugs are found later, when they cost more.

## Current state

- **One-shot command.** `diffthread analyze` (`packages/cli/src/program.ts`) runs `analyze()` (`packages/core/src/analyze.ts`), prints, and exits. Signal handlers are removed when the analysis ends, so a command that stays open needs its own stop handling. `packages/web` is an empty placeholder.
- **Code text is gone at the end.** `analyze()` always removes its two temporary checkouts. The Walkthrough holds changed lines and the start line of unchanged symbols: no end lines, no text, and no real file path for an unchanged template.
- **Link positions are run-only.** `symbol-walk.ts` visits every use but keeps the earliest start per edge, for story ordering. Template links have no position, though the Angular syntax tree carries one. A modified symbol is walked on head only, so a link its change deleted is not recorded unless the symbol it led to was removed too.
- **Facts.** Callers not updated, gaps and use counts of changed symbols can mostly be derived from the Walkthrough today. Circles need a path search. Test links are by import only: a test that imports a class counts for every changed member of it.
- **Limits.** Callers are capped at 5 per symbol and context at 200 symbols, so some circles and callers are not in the output. Three of five saved real outputs hit the 200 limit.
- **Size.** Five saved real outputs are 0.77 to 1.02 MB as indented JSON, with up to 135 changed and 200 context symbols.
- **Browser use of core.** The root export of `@diffthread/core` pulls in ts-morph and Node modules, so a page can import its types but not its constants or helpers.

## Approaches considered

### A — Prepare everything once, serve it from the command

The analysis produces one data package. `diffthread view` then serves a prebuilt page and that package from the user's own machine until Ctrl-C.

- **Fits the existing code:** the analysis still runs once and cleans up. New parts: collecting code text, a small server, the page.
- **Fits best practice:** Playwright's `show-report` ([docs](https://playwright.dev/docs/test-reporters), undated) and webpack-bundle-analyzer ([repo](https://github.com/webpack-contrib/webpack-bundle-analyzer), undated) serve from localhost. Such servers have leaked source code to other websites ([GHSA-vg6x-rcgg-rjx6](https://osv.dev/vulnerability/GHSA-vg6x-rcgg-rjx6), 2025-01-21), so requests must be checked.
- **Trade-offs:** the reviewer can't load code the analysis didn't collect.

### B — Live server that keeps the analysis running

- **Fits the existing code:** poorly. The analysis is built to run once; both ts-morph projects and checkouts would stay open.
- **Fits best practice:** same localhost model and risks as A.
- **Trade-offs:** allows expanding past the context limits, but could hold up to about 1 GB of memory (DT-002 measurements) and leaves checkouts behind after a crash.

### C — One HTML file, no server

- **Fits the existing code:** simplest; the command writes a file.
- **Fits best practice:** Vitest offers a single-file report and warns that it can become very large and slow ([docs](https://vitest.dev/guide/ui), undated).
- **Trade-offs:** no server to attack, but the editor jump (R12) is limited, and a file full of private code is easy to share by accident.

## Chosen approach and why

**A, with a swappable connection between the page and whatever hosts it** (user decision, 2026-12-15). It meets every requirement without keeping the analysis alive, works offline, and needs no setup beyond the command. It is not a hosted service.

The page gets its data and sends its actions through one small `ReviewHost` interface. This epic builds one host, the local server. A VS Code extension could later supply its own: VS Code recommends passing messages to a page over a localhost server, which breaks on remote workspaces ([remote extensions guide](https://github.com/microsoft/vscode-docs/blob/main/api/advanced-topics/remote-extensions.md), 2026-12). The extension is out of scope here.

B lost on memory and cleanup for a feature the design doesn't ask for. C lost on R12 and on accidental sharing; the same package makes a single-file export easy to add.

## Diagrams

### Components: what is built or changed

```mermaid
flowchart LR
  VCS[vcs-git<br/>unchanged] -->|before and after copies| Core[core: analysis<br/>+ positions, facts]
  Core --> Pack[Review package<br/>Walkthrough + full files]
  Pack --> Server[cli: view server]
  Server <--> Host[ReviewHost]
  Host <--> Page[web: React page]
  Server --> Editor[User's editor]
```

### Sequence: one run of `diffthread view`

```mermaid
sequenceDiagram
  participant U as Reviewer
  participant C as diffthread view
  participant A as core
  participant P as Page
  U->>C: run
  C->>A: analyse, showing progress
  A->>A: collect code, remove checkouts
  A-->>C: review package
  C->>P: open with a one-run key
  P->>C: ask for the package
  C-->>P: review package
  P->>C: open this file in the editor
  U->>C: Ctrl-C, server stops
```

## Technical decisions

### TD1 — React for the page

- **Options considered:** A — React with `@xyflow/react` 13.1 (MIT); B — Vue with `@xyflow/vue` 2.1 (MIT)
- **Chosen:** A
- **Why:** DiffThread can review `.tsx` files but not `.vue` files, which would land in "not in project". The React map library also has the longer track record: `@xyflow/vue` 2.0 was released on 2026-11-16 ([npm](https://www.npmjs.com/package/@xyflow/vue)). Component links (`<Card />`) should resolve today, but no test covers them, so a fixture is added.

### TD2 — Code text travels in a separate package

- **Options considered:** A — a package beside the Walkthrough; B — text inside the Walkthrough JSON; C — read from git on demand
- **Chosen:** A
- **Why:** the Walkthrough stays small for its other readers, and any host can show the package. B bloats `--json` for everyone. C ties the page to a running command and git.
- **Shape:** `{ walkthrough, sources, setAside }`, from a second core entry point that shares `analyze()`'s stages.
  - `sources`: the before and after text of every file with a changed or context symbol, linked templates and styles included, read from the checkouts before cleanup, so core still knows nothing about git. A renamed file pairs its old and new path.
  - `setAside`: the diff hunks of test files and of the files the Walkthrough lists without hunks (lockfiles, generated, config), so they can be opened (R3). A pure rename has nothing to open and says so.
  - Anything too large, binary or not valid UTF-8 is listed as left out, with the reason. Everything is sorted and deterministic, like the Walkthrough.

### TD3 — Positions and ranges go in the Walkthrough

- **Options considered:** A — a separate table of uses, keyed by link; B — positions on `Edge`
- **Chosen:** A
- **Why:** several places merge edges by their key, so positions on `Edge` would overwrite each other. This is a `SCHEMA_VERSION` bump. DT-021 (#40), whose criteria leave templates out, was split rather than widened: DT-021 covers TypeScript code and DT-023 (#48) Angular templates.
- **Uses:** every use of a link and of a gap (an unresolved edge), with its side, start and end. All uses on head are listed; uses on base only for a link that has none on head, so the result never depends on what a run happened to walk. Uses are deduplicated by position and sorted.
- **Ranges:** for each changed and context symbol, a list of spans with side, real file path, and start and end line. A symbol can have several spans, and a template's file differs from its class's.
- **Templates:** a use in a template takes its position from the Angular syntax tree. Where an inline template's position can't be mapped exactly, it points to the whole template and says so; it is never guessed. The template parser treats a lone `\r` as a line break and the rest of the pipeline doesn't, so positions are converted to the `\n`-only rule.
- **Class and template links:** a class's link to its template or styles points to the `templateUrl`, `styleUrl` or inline entry in its decorator. A shared template's link back to a class has no exact line, and the page says so.
- **Story order doesn't change:** it keeps using today's earliest positions. Template positions never feed it.

### TD4 — Our own layout, moved and zoomed with React Flow

- **Options considered:** A — our own tree layout, one tree for each story; B — `@dagrejs/dagre` (MIT); C — `elkjs` (EPL-2.0 or GPL-3.0-or-later); D — our own layout by what uses what, with boxes of files on a big change
- **Chosen:** D, changed on 2026-12-24 (was A, refined over time)
- **Why:** A follows the reading order, but on a large change it gives a thin column that can't be read. This repo's own change for the map by folder has 293 cards, its whole map fits at less than 5 %, and one of its 12 stories holds 245 of the 278 changed pieces. With D it opens as 9 boxes with 29 lines, at 69 %. B and C choose their own order to reduce crossings, and ELK's model order can be scrambled ([ELK blog](https://eclipse.dev/elk/blog/posts/2023/23-01-09-constraining-the-model.html), 2023-01). They were not tried: D did what was asked without a new dependency. Other layouts of our own were, and the [design of the map](DS-001-map-layout.md) says how they did.
- **Rules:** in the design of the map, with every number, and in decision record [0098 The map, laid out by what uses what](../decisions/0098-the-map-laid-out-by-what-uses-what.md). Layout stays a few pure functions, so it can be replaced.
- **Same layout every time:** card sizes are computed from content and mode, never measured in the browser. The places are worked out for a fixed room, whatever the window.
- **Until it is built** the page keeps A.

### TD5 — Our own code view, with a pluggable highlighter

- **Options considered:** A — our own view with Shiki (MIT); B — `@pierre/diffs` (Apache-2.0); C — CodeMirror merge (MIT)
- **Chosen:** A. The view works with plain text. Coloring plugs in behind one function and is left open for a contributor, as a ticket outside this epic. The preferred highlighter is Shiki with its GitHub themes.
- **Why:** link highlights, gap labels and unchanged-line marks are specific to DiffThread. GitHub highlights with TextMate grammars ([Linguist](https://github.com/github-linguist/linguist/blob/main/CONTRIBUTING.md), undated), and so does Shiki ([README](https://github.com/shikijs/shiki), undated).
- **Layout:** one column by default, side by side as an option and the default in full screen.

### TD6 — Facts are computed in core

- **Options considered:** A — in core, as part of the Walkthrough; B — in the page
- **Chosen:** A, before any page work, because the overview and the map both show them
- **Why:** they are analysis, so they belong in core, are snapshot-tested, and can be read by other tools later, as the design asks.
- **Callers not updated:** a signature-changed symbol with at least one direct caller that did not change, hidden callers included. Callers are the same as hop 1 of DECISIONS.md, "Affected by a signature change", so there is one rule. A caller in a file that changed but is set aside (generated, config) is not counted as "not updated".
- **Circular dependency:** a circle of two or more symbols, at least one of them changed, over calls and references. Type-only links and self-calls don't count; story order does follow type links, and that difference is intended.
  - It is found with the same walk order as the stories. Each link that leads back to a symbol on the current path closes one circle, so there is at most one per link.
  - The path shown is the shortest one from that symbol back to the closing link, with ties broken by symbol order.
- **Gap:** an unresolved edge that starts in the symbol. The gaps section also lists `metadata.warnings` (such as unparsed templates and unresolved imports), which belong to no card.
- **Widely used:** three or more distinct users, hidden callers included. Given for changed symbols only, since callers of unchanged code are not fully searched.
- **No changed test:** no added or modified test file imports the symbol. Deleted tests don't count. Not given for removed symbols, or when an import in a changed test could not be resolved.
- The page says that circles and users past the analysis limits may be missing.
- **Check on D7:** the facts were counted on six real changes, "no changed test" on five of them, DT-042 (#91), and D7 holds: [0123 Three facts warn, and two kinds of caller still count](../decisions/0123-three-facts-warn-and-two-kinds-of-caller-still-count.md).

### TD7 — The local server trusts only its own page

- **Options considered:** A — checks on every request; B — rely on the browser's own protections
- **Chosen:** A: listen on `127.0.0.1` at a free port; reject any other `Host` or `Origin`; require a random key made for each run; send no cross-origin headers; serve a strict content security policy with no outside addresses.
- **Why:** past leaks came from missing Host and Origin checks ([GHSA-vg6x-rcgg-rjx6](https://osv.dev/vulnerability/GHSA-vg6x-rcgg-rjx6), 2025-01-21). The per-run key is our own addition (uncited). Reviewed code is only ever rendered as text, and lint bans raw HTML rendering in `packages/web`.

### TD8 — What the page may import from core

- **Options considered:** A — a browser-safe entry point with core's types, constants and pure helpers; B — copy what the page needs
- **Chosen:** A: `@diffthread/core/types`
- **Why:** the root entry pulls in ts-morph. Copying would break the named-constants convention and let the two drift.

### TD9 — The page ships inside the `diffthread` package

- **Options considered:** A — copy the built page into the CLI package; B — publish `@diffthread/web`
- **Chosen:** A
- **Why:** one install, nothing to download at run time. No source was found on how other tools do this (uncited). `@diffthread/web` stays private. Fonts and scripts are bundled, and the licenses of bundled packages ship with it. Only packages with licenses compatible with MIT distribution are used, and no paid service.

### TD10 — Opening the editor

- **Options considered:** A — `launch-editor` (MIT); B — editor links such as `vscode://`; C — our own launcher
- **Chosen:** A, version 2.14.2 or later
- **Why:** it knows many editors. Earlier versions had a command injection on Windows ([GHSA-587h-7wmj-h5pm](https://osv.dev/GHSA-587h-7wmj-h5pm), 2026-10-20), so the server also opens only files listed in the package, by index and never by a path the page sends. B had no reliable source.

- **When the files differ** (user decision, 2026-12-15): the editor opens the reviewer's own file, which may not be the reviewed code. The server compares it with the head text in the package, ignoring CRLF. If it differs, the file still opens and the page warns that the line may be off. If it no longer exists, or the code was removed by the change, the button is off and says why.
- The repository's folder is passed to the server at run time. It is never part of the package or the Walkthrough.

### TD11 — Tests

- **Options considered:** A — logic in Vitest, plus a few Playwright tests with axe; B — everything in a browser
- **Chosen:** A. Layout, facts, server and page logic run on Ubuntu and Windows. The few browser tests run on Ubuntu only.
- **Why:** most of the risk is in pure functions and the server. Automated checks find only part of accessibility problems ([Deque](https://www.deque.com/blog/automated-testing-study-identifies-57-percent-of-digital-accessibility-issues), 2021), so keyboard use is also checked by hand.

### TD12 — Starting values

- Every box starts open when the map fits at 60 % or more in the reviewer's own window with every box opened, compact and with all lines, and otherwise every box starts closed (2026-12-30; from 2026-12-27 it was asked in a fixed room of 1390 × 631 pixels; from 2026-12-24 a small one opened with every card). This replaces "stories start closed above 20 cards", which the page keeps until the new map is built. Folders keep that rule until the map by folder goes.
- The command shows progress while the analysis runs (4 to 10 seconds on real changes), then prints the address and opens the browser. `--no-open` only prints it.
- Reviewed marks live in the page's memory only. Nothing is written to disk, so the "Read-only tool" rule holds.
- Opening a saved review package is not in this epic.

## Technical risks

| Risk                                                                                 | Impact                                                      | Mitigation                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The layout is crowded or crossed on a large change                                   | The map fails where it matters most                         | It was, with a tree for each story. Boxes of files (TD4) were tried on seven real changes: at most 29 lines between boxes, and at most 10 crossings of the lines that a pick lights. Tried again on six real changes once built                                                                                                                                                                                                                                   |
| 100 to 300 cards are slow: no reliable numbers were found                            | R13 not met                                                 | Measure at 135 changed and 200 context cards, and above that, since direct neighbours are never cut. The new layout takes about 80 milliseconds for 293 cards and draws files, not cards, on a big change. Every card at once was measured on a trial page on 2026-12-27: moving it was slow with something picked, until all faint lines got one strength together. The [design of the map](DS-001-map-layout.md#speed) has the rule and what a build must reach |
| Another website reads the code from the local server                                 | Private code leaks                                          | TD7, with tests that send a wrong Host, Origin and key                                                                                                                                                                                                                                                                                                                                                                                                            |
| Code under review runs in the page                                                   | The page can be taken over                                  | Text-only rendering, content security policy, a fixture with hostile names and code                                                                                                                                                                                                                                                                                                                                                                               |
| Circles or callers past the limits are missing                                       | A path looks complete when it isn't                         | The page shows where loading stopped and how many callers are hidden                                                                                                                                                                                                                                                                                                                                                                                              |
| A link deleted inside a modified symbol is not recorded when its target still exists | The reviewer doesn't see that a call was removed            | The deleted line is still shown in the code; the page states the limit                                                                                                                                                                                                                                                                                                                                                                                            |
| Every use in the output makes the JSON large                                         | Slower page and `--json`                                    | Measure the growth in step 1. Large files outside the project are DT-020 (#37), a separate ticket; step 5 measures whether it is needed                                                                                                                                                                                                                                                                                                                           |
| Use positions are recorded twice or change story order                               | Wrong highlights, changed output                            | Deduplicate by position; a test that story order is unchanged on every fixture                                                                                                                                                                                                                                                                                                                                                                                    |
| Output depends on `Map` order or the machine                                         | Breaks determinism                                          | Explicit sorting; determinism lint rules extended to facts and layout; byte-identical tests on both systems                                                                                                                                                                                                                                                                                                                                                       |
| Line endings: CRLF, or a lone `\r`                                                   | Highlights on the wrong line                                | One `\n`-only rule everywhere, template positions converted to it, with fixtures                                                                                                                                                                                                                                                                                                                                                                                  |
| DiffThread reads one tsconfig per run                                                | Its own pull requests that touch core and web need two runs | Known limit, already on the roadmap                                                                                                                                                                                                                                                                                                                                                                                                                               |
| A busy card's path lights most of a large map (D4)                                   | The highlight says nothing                                  | It did: a type with 10 users lit 178 of the 332 cards and tags on this repo's own change. D4 changed on 2026-12-24: direct links in full, what is further on softer                                                                                                                                                                                                                                                                                               |
| Circle warnings are common on real code                                              | The warning stops standing out                              | They are rare: 2 of 358 changed pieces on six real changes have one, DT-042 (#91). The circles behind them, five in all, stay inside one class and say little, so DT-072 (#257) is to leave those out                                                                                                                                                                                                                                                             |
| Blank-line changes (DT-022 (#41)) appear as odd pieces of code                       | The map and code panel look broken                          | Land DT-022 before step 5                                                                                                                                                                                                                                                                                                                                                                                                                                         |

## Implementation steps

| #   | Step                                                                                                                                                         | Delivers        | Depends on |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ---------- |
| 0   | Set up the web UI with an empty page: the `diffthread view` command, the protected local server and the packaged page                                        | R14             | —          |
| 1   | Record every place a link or gap sits in TypeScript code, with a fixture for React component links                                                           | R6, R8          | —          |
| 1b  | The same for Angular templates, and for links between a class and its template or styles                                                                     | R6, R8          | 1          |
| 2   | Compute the facts in core: callers not updated, circular dependency, gap, widely used; count them on the six real changes                                    | R4, R8, R9      | 1b         |
| 3   | Produce the review package: code text before and after, line ranges, the content of set-aside files, and the browser-safe entry point                        | R3, R5, R7      | 2          |
| 4   | Fill the page: `diffthread view` runs the analysis and shows the overview with its warnings, the set-aside list and the gaps section                         | R1, R3, R8, R14 | 0, 3       |
| 5   | The map: story layout, cards with their markers and filters, zoom, compact and detailed, closed stories and the legend; then a trial on the six real changes | R2, R4, R13     | 4          |
| 6   | The code panel: before and after code beside the map, resizable and full screen, with surrounding code, gap labels and set-aside files                       | R3, R5, R7, R8  | 5          |
| 7   | Follow a path: highlight a story, card, link or circle, and bring its exact lines into view; checked on the six real changes                                 | R6, R9          | 6          |
| 8   | Judge it on real pull requests written with AI tools, and fix the speed and keyboard problems found                                                          | R13, R15        | 7          |
| 9   | Reviewed marks while the page is open, and opening code in the editor                                                                                        | R10, R12        | 6          |
| 10  | Mark changes no changed test imports, and the folder view of the map                                                                                         | R11, R16        | 7          |

- Steps 1, 1b, 2 and 3 run in order, because each changes the output and its snapshots.
- Step 0 needs nothing from steps 1 to 3: it is the first half of the original step 4, moved to the front so the build, packaging and Windows questions are settled before any reviewed code reaches the page.
- Step 0 also updates the recorded docs: ROADMAP.md (M2 has started; expanding past the context limits is not in this version), ARCHITECTURE.md and the CLI thinness convention (the CLI may host the local server, still no analysis), and DECISIONS.md.
- Keyboard use and meaning without color (R15) are part of every page step; step 8 checks them as a whole.
- Steps 9 and 10 are nice-to-haves and can move out without affecting the rest. Syntax coloring is a ticket outside this epic (TD5).
- The map of steps 5, 7 and 10 got a new layout on 2026-12-24 (TD4). The stories that build it are in EP-002 (#44).

## Requirement changes

| Requirement      | Problem                                                                                                                               | What the user decided                                                                                                                                                                      | Design re-signed |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| R10              | Keeping marks between runs means writing outside temporary folders, which the "Read-only tool" rule forbids                           | Changed to marks that last while the page is open; saving them may come later                                                                                                              | 2026-12-15       |
| R11              | Test links are known by import only, so "use" can't be checked                                                                        | Changed to "no changed test imports", with a note about classes                                                                                                                            | 2026-12-15       |
| R2               | On a large change the map by story is a thin column that can't be read, and closed stories show no links                              | Changed to boxes of files that mostly use each other, or every card, with a switch, and Focus on a box or a card. The stories stand above the map (D8)                                     | 2026-12-24       |
| R6               | A busy card's whole path lights most of the map                                                                                       | Changed to direct links in full and what is further on softer (D4), with what comes in and what goes out told apart, and a line that lists its links                                       | 2026-12-24       |
| R16              | It was a second way to group the map by story, and that map goes                                                                      | Changed to: by folder instead of by what uses what. Selecting works the same there                                                                                                         | 2026-12-24       |
| R2, R6, R10, R13 | Two rounds on a page to press: Jj wants to open files where they stand, mark cards on the map, and see a pick the same way everywhere | Changed: a box opens in its place or in a view of its own, a small change starts with every box opened, marks on the map, and a map that stays smooth to move                              | 2026-12-27       |
| R17              | Jj, on the second round: "We need to minimise the jumps in the UI as much as possible as its disorienting to follow"                  | New: what is pressed stays in place, and what has to move is seen moving. Since 2026-12-28 also: "When a box opens or closes, the view stays where it is, and everything else makes room." | 2026-12-27       |
| R16              | Jj, asked if the map by folder can go: "Yeah we can remove it"                                                                        | Dropped. The page keeps it until its second view, "Symbols", is built                                                                                                                      | 2026-12-27       |
| R8, R9           | On the new map a card in a group has room for its name and one short line                                                             | Changed to short words on small cards, "2 gaps" and "circular", with the full story one press away                                                                                         | 2026-12-25       |
| R2, R6           | In a small window the boxes started open at a size that can't be read, and "it" in "uses it" has to be worked out                     | Changed: the boxes start open when their cards can be read in the reviewer's own window, and the words are "referenced by" and "references"                                                | 2026-12-30       |

## Change Log

| Date       | Who                       | Change                                                                                                                                                                                                                                                                                                                                                       |
| ---------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Created: approach A with a swappable host, React, separate code package, own layout and code view. All four nice-to-haves are in scope (user decision)                                                                                                                                                                                                       |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Implementation steps agreed; R10 and R11 changed (see Requirement changes)                                                                                                                                                                                                                                                                                   |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Epic critic review (no Critical, 4 High). Facts moved before the page, so the overview and map can show them; set-aside files get content to open; gaps get positions; the largest step is split into plans. Also made exact: the rules for circles, callers, tests and positions, template file paths, the browser-safe entry point, and the docs to update |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Opening the editor when the reviewer's file differs from the reviewed code: open it with a warning (user decision)                                                                                                                                                                                                                                           |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Clearer diagram labels for what "code" means. Signed off                                                                                                                                                                                                                                                                                                     |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Epic EP-002 (#44) created                                                                                                                                                                                                                                                                                                                                    |
| 2026-12-20 | Jj Van Stone (jjvanstone) | Implementation steps matched to EP-002's Stories table: step 0 (the empty page, first half of step 4) and step 1b (Angular templates, split from step 1) added, steps 1 and 4 reworded, step 2 depends on 1b and step 4 on 0 and 3. TD3: DT-021 was split into DT-021 and DT-023, not widened                                                                |
| 2026-12-24 | Jj Van Stone (jjvanstone) | A new layout for the map, from the trial DT-035 (#83): TD4 with its heading, TD12, three risks, and R2, R6 and R16 under Requirement changes                                                                                                                                                                                                                 |
| 2026-12-25 | Jj Van Stone (jjvanstone) | From the review of DT-035 (#83): R8 and R9 under Requirement changes, when folders start closed under TD12, and the name of record 0098 under TD4                                                                                                                                                                                                            |
| 2026-12-27 | Jj Van Stone (jjvanstone) | From three rounds on a page to press: TD12, one risk, and R2, R6, R10, R13, R16 and R17 under Requirement changes. Signed off again                                                                                                                                                                                                                          |
| 2026-12-30 | Jj Van Stone (jjvanstone) | From DT-056 (#107) and DT-067 (#211): TD12, and R17, R2 and R6 under Requirement changes                                                                                                                                                                                                                                                                     |
| 2027-01-01 | Jj Van Stone (jjvanstone) | From DT-042 (#91): the check on D7 under TD6, and the risk about circle warnings, say what was counted                                                                                                                                                                                                                                                       |
