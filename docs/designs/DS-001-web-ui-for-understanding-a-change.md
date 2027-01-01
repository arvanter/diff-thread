# Design: Web UI for understanding a change

**ID:** `DS-001`
**Status:** `Signed Off`
**Epic:** EP-002 (#44)
**Earlier epics:** None
**Technical design:** `docs/designs/DS-001-web-ui-for-understanding-a-change-technical.md`
**Docs copy:** `docs/designs/DS-001-web-ui-for-understanding-a-change.md`
**Author:** Jj Van Stone (jjvanstone)
**Created:** 2026-12-15
**Updated:** 2027-01-01

---

## Summary

A local web page, opened with `diffthread view`, that shows a change as a map of connected cards the reviewer can skim and then zoom into, down to the code. It is for engineers who have to understand and judge code that AI tools wrote, without relying on another AI to explain it. This is milestone M2 in `docs/ROADMAP.md`.

## What we're building

You run `diffthread view` on a change and a page opens in your browser. It starts with a summary: how big the change is, what its stories are, and which parts carry risk markers. Formatting, lockfiles and tests are set aside but still counted.

You see a map of the change, in which code stands close to the code it is linked with. You can see the change at a high level, as boxes of files that mostly use each other, and then go in for more detail, down to cards that contain details of each piece of code. The stories stand above the map, and each can be read step by step in a logical order. When a card is selected, what references it and what it references are highlighted, and its code changes or details open beside the map, along with the surrounding context. Anything DiffThread couldn't work out is shown in its own section, and gaps are shown with their reasons.

The page never says whether the change is good. It shows the facts and the connections, and the person decides.

## Why

### The problem

AI tools now write code faster than people can understand it. When a change is flagged as risky, an engineer has to judge code that possibly no person wrote or has fully read. Pull requests carry a lot of noise, and a wall of diffs in file order makes them slow to understand and easy to wave through. DiffThread already works out a logical reading order, which read naturally on six real changes (DT-008 (#38)), but its only readable output is dense terminal text.

### Who it's for

Engineers who produce code with AI tools: agents, software factories or vibe coding. They use the page when a workflow has flagged a pull request as risky and it needs a human review, and in similar cases. They often arrive without knowing this part of the code, and may have no author to ask.

### If we don't build it

Risky changes keep being reviewed as raw diffs, so people approve code they don't fully understand, and bugs are found later, when they cost more. DiffThread's ordering stays hard to use, because the terminal text is hard to read.

### How we'll know it worked

Tested on real pull requests written with AI tools:

- A reviewer can trace a path from where it starts to where it ends, reading the real code at each step, without opening the raw diff or their editor
- A reviewer can point to the parts that need the most care and say why
- A reviewer finds real problems (bugs or possible optimizations) that they would have missed, or found later, in a normal diff view

## Requirements

| #   | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Tag          | Delivered by |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------ | ------------ |
| R1  | Overview first: the first screen shows how big the change is, its stories, and where the risk markers are                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | must-have    |              |
| R2  | A map of the whole change: code stands close to the code it is linked with, and the reviewer can drag the map around and zoom between a high-level view and the details, as in a design canvas. It opens in the view "Files": boxes of files that mostly use each other, with lines between the boxes, sizes and warnings. Each box can be opened, in its place or in a view of its own, and then shows the cards of its files and the lines between the files. The boxes start open when all their cards can be read at once in the reviewer's window, and closed otherwise. A switch leads to a second view, "Symbols", with every card, where what uses a piece of code stands to the left of it. The stories stand above the map, and reading one lights its code step by step, in order. Removed code has a red tint, and unchanged code is quieter. A button switches all cards between compact and detailed, and zooming never changes that. A legend explains its marks and colors | must-have    |              |
| R3  | Noise set aside: formatting, lockfiles, generated files and tests stay out of the main flow, but are counted and can be opened                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | must-have    |              |
| R4  | Risk markers: cards show facts that can be checked against the code (such as a changed signature whose callers did not change, or code used in many places), and the reviewer can filter by them. Only three facts count as a warning and mark the card as such: callers not updated, a circular dependency, and a gap. The page says that code without a warning can still have bugs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | must-have    |              |
| R5  | Code in place: selecting a card opens its before and after code beside the map, without losing the reviewer's place. The code panel can be resized and opened full screen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | must-have    |              |
| R6  | Follow a link: selecting a story highlights its code and the links in it; selecting a card, a file or a box highlights what references it and what it references directly, tells the two apart, and includes links through unchanged code. What is linked further on stays visible but softer, with how much there is. The rest is dimmed, and nothing moves. All of that looks the same in every view. Focus on a card then shows everything the code is directly linked with, says how much is further on and whether that may be incomplete, and opens it step by step. Selecting a line lists the links behind it, and selecting one of those brings its exact lines into view and highlights them. A link is shown at every place a symbol is used, and one that comes from an unchanged line is marked                                                                                                                                                                               | must-have    |              |
| R7  | Surrounding code: the reviewer can open the unchanged code around a change, including the functions that call it or that it calls                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | must-have    |              |
| R8  | Honest gaps: anything DiffThread couldn't link or classify is shown in its own section, with the reason. A gap is labeled as a gap on a detailed card and in its code. What couldn't be followed is named one press away: in the code, and on a detailed card in focus. A compact card only has the mark of a warning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | must-have    |              |
| R9  | Clear circular dependencies: a detailed card says so only where the circle closes, and a small one with the word "circular". The full path (A → B → A) is written out one press away: in the code panel, on a detailed card in focus, and above the map while it is followed. Following it highlights the whole circle in a different color from a normal path                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | must-have    |              |
| R10 | Track progress: the reviewer can mark cards as reviewed, one by one or all of a file at once, also on the map itself. Unchanged code isn't counted. The marks last while the page is open; keeping them for later is out of scope for now                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | nice-to-have |              |
| R11 | Untested changes: changed code that no changed test imports is marked, with a note that older tests may still cover it, and that importing a class counts for all its methods                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | nice-to-have |              |
| R12 | Jump to the editor: a piece of code can be opened in the reviewer's editor at the right line                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | nice-to-have |              |
| R16 | Dropped on 2026-12-27. It was: module view, the same change shown by folder. The page keeps it until its second view, "Symbols", is built                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | –            |              |
| R17 | Nothing jumps: what the reviewer presses stays where it is in the window as far as the map allows, nothing around the map moves its frame, and what has to move is seen moving. Who asked their system for less motion sees it at its new place at once. When a box opens or closes, the view stays where it is, and everything else makes room                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | must-have    |              |
| R13 | Stays quick on big changes: the largest change judged so far had 110 changed symbols in 33 stories. The map stays smooth to move, whatever is picked                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | quality need |              |
| R14 | Private and read-only: everything stays on the reviewer's machine, and the reviewed repo is never changed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | quality need |              |
| R15 | Accessible: everything works by keyboard, and nothing relies on color alone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | quality need |              |

## Scope

### In scope

- The `diffthread view` command, which opens the page on the reviewer's machine
- The same kind of change `diffthread analyze` handles today: committed changes in one TypeScript repo, on one tsconfig, Angular templates and styles included
- The overview, the map, the code panel, risk markers, path highlighting and the section for gaps
- The nice-to-haves (R10 to R12), only if they fit

### Out of scope

- AI chat about the change: a later epic. Nothing here should block an agent from reading the same facts
- Risk scores, or any verdict on whether the change is good (D1)
- Why a workflow flagged the pull request: DiffThread doesn't have that information, and it fits better with later workflow or GitHub work
- Writing review comments or approving pull requests: that stays in GitHub
- Hosting the page for a team: the reviewer runs the command locally
- Uncommitted changes: the main case is a flagged pull request, which is always committed, and this needs a change to the analysis as well as the page
- C#, and several repos or tsconfigs at once: already on the roadmap for later
- Editing code from the page: DiffThread is read-only
- Saving reviewed marks after the page is closed: may be looked at later

## Visual concept

- **Mockup (concept, not final):** [DiffThread web UI concept](https://claude.ai/artifact/WsBRJMBJoLV2v7PSXQB2md), made with Claude Design. It is private to its author until shared, and its sample change is invented
- **The map, agreed on 2026-12-24:** `docs/designs/DS-001-map-layout.md`, with pictures of real changes. It replaces the map of the mockup

The look is calm and code-first: mostly neutral, with color used only where it means something (added, removed, risk, what is selected with what references it and what it references, circular dependency), in light and dark. More themes may come later. The colors, with every other value of the page's look, are in the [design system](design-system.md) since 2026-12-26.

## Decisions

### D1 — How the page helps find risky changes

- **Options considered:** A — show checkable facts and let the person judge; B — give a risk score or ranking; C — no risk help in the first version
- **Chosen:** A
- **Why:** every marker can be checked against the code, so it can be trusted. A score's weights would be our guess, and a low score could make someone skip a real bug. C leaves out one of the main goals.

### D2 — Path highlighting is a must-have

- **Options considered:** A — must-have, including jumping to the exact lines; B — highlighting on the map is a must-have, jumping to the exact lines a nice-to-have; C — all nice-to-have
- **Chosen:** A
- **Why:** following the important paths is a main goal. The exact lines need DT-021 (#40), which records where each link sits in the code.

### D3 — The visual concept starts fresh

- **Options considered:** A — build on the earlier throwaway prototypes; B — start from the requirements alone
- **Chosen:** B
- **Why:** the prototypes were made to judge the story order, and should not steer the design.

### D4 — How much lights up when a card is selected

- **Options considered:** A — its direct links, with a Focus button for what is further on; B — the full path straight away; C — its direct links in full, and the rest of the path visible but softer
- **Chosen:** C, changed on 2026-12-24 after the page was tried on large changes (was B)
- **Why:** the risk of B came true. On this repo's own change for the map by folder, a type with 10 users lit 178 cards and 412 lines that crossed other lines 5,164 times. With C its direct links can be followed by eye, and the whole path stays in view, which was the reason for B.

### D5 — Compact and detailed cards are a choice, not a zoom level

- **Options considered:** A — cards change from detailed to compact as the reviewer zooms out; B — a button switches between them, at any zoom
- **Chosen:** B
- **Why:** cards that change while zooming are distracting, and the reviewer should decide how much detail to see.

### D6 — What counts as a module

- **Options considered:** A — the folder, with a control to go up or down a level; B — the folder directly holding the file; C — Angular modules (`NgModule`)
- **Chosen:** A, until 2026-12-27. Then Jj dropped the map by folder (R16), and with it the question
- **Why:** it works in any TypeScript repo and can be built from the file paths already in the Walkthrough. B splits deeply nested projects into many tiny boxes. C needs new, Angular-only analysis. The view is a nice-to-have, so the first version can ship with stories only.

### D7 — Which facts count as a warning

- **Options considered:** A — only callers not updated, circular dependency and gap; B — any of the five facts; C — the reviewer picks
- **Chosen:** A
- **Why:** if most cards carry a warning, it tells the reviewer nothing: with B, 7 of the mockup's 12 cards had one. "Widely used" and "no test updated" stay as labels and filters. C is one more thing to set up before starting. Confirmed on 2026-12-31 on six real changes, DT-042 (#91): 27 of 358 changed pieces have at least one of the three warnings (8%), between 3% and 20% for each change. With B it would be at least 113 (32%). Recorded in [0123 Three facts warn, and two kinds of caller still count](../decisions/0123-three-facts-warn-and-two-kinds-of-caller-still-count.md).

### D8 — How the map opens on a big change

- **Options considered:** A — stories start closed and are opened one by one; B — everything open; C — one story at a time; D — boxes of files that mostly use each other, with lines between the boxes
- **Chosen:** D, changed on 2026-12-24 (was A), with a switch to every card. The two views are called "Files" and "Symbols". Since 2026-12-27 a small change opens with boxes too, all of them opened, and since DT-067 (#211) whether the boxes start open is asked in the reviewer's own window
- **Why:** closed stories show no links, so the first look said nothing about how the change hangs together, and one story can hold nearly all of it. D shows the whole change at once: the largest one tried, 293 cards, opens as 9 boxes in one window. B is still too much to skim, and C still loses the map of the whole change.

## Risks and unknowns

| Risk or unknown                                                                                                    | Impact                                                                                                | Mitigation, or how we'll find out                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The map is too crowded on a big change: the mockup has 12 cards, the largest change tried 293                      | Skimming, the main goal, fails where it matters most                                                  | A big change opens as boxes of files (D8). Tried on seven real changes on 2026-12-24: the largest fits in one window with 29 lines. Tried again on six real changes once it is built |
| A busy card's path lights most of a large map (D4). This came true on 2026-12-24, with the whole path lit the same | The highlight stops telling the reviewer anything                                                     | Direct links are lit in full and what is further on is softer (D4), and Focus shows one card with only what is linked with it                                                        |
| A reviewer reads "no warning" as "safe"                                                                            | A real bug is waved through                                                                           | The page says that warnings are facts, not a verdict, that code without one can still have bugs, and it never shows an all-clear                                                     |
| Warnings are more common on real changes than in the mockup                                                        | The mark stops standing out                                                                           | They are rare: 8% of the changed pieces on six real changes, DT-042 (#91). "Callers not updated" and circles do mark code with nothing wrong: DT-072 (#257) is to correct that       |
| Links are missing from the map (gaps, or reads not linked yet, DT-015 (#24))                                       | A path looks complete when it isn't                                                                   | Gaps are shown with reasons (R8); DT-015 lands before the UI is judged                                                                                                               |
| The page shows code from a change nobody has checked yet                                                           | Text in that code could run in the page, or another website could read the code from the local server | Treat all code as plain text, and only answer requests from the page itself                                                                                                          |
| It works on our own pull requests but not on AI-written ones, which may be larger or messier                       | The main use case isn't met                                                                           | Judge it on real pull requests written with AI tools, as the success signals say                                                                                                     |

## Feasibility worries

- **R6, exact lines:** these positions are not in the Walkthrough yet. DT-021 (#40) adds them, but links from Angular templates have no position.
- **R7, surrounding code:** the Walkthrough holds changed lines and the location of unchanged code, not its text, and the checkouts used for the analysis are temporary.
- **R2, drawing the map:** placing 100 or more cards with few crossing lines, and the same way every time, may be hard.
- **R4 and R7, callers:** the analysis limits how many callers and how many steps away it loads, so "used by" lists can be incomplete and must say so.
- **R11, untested changes:** a test imports a class, not one of its methods, so the marker may not be precise enough to trust.
- **R12, opening the editor:** each editor does this differently, and a web page can't start programs by itself.
- **R13, speed:** the analysis alone took 4 to 10 seconds on real changes, before the page can show anything.

## Open questions

- [x] 1. How does the map open on a big change, so it can still be skimmed? As boxes of files that mostly use each other (D8). Until 2026-12-24: stories start closed — **Blocks the technical design:** No longer
- [x] 2. How many uses make code "widely used"? Three, as in the mockup — **Blocks the technical design:** No
- [x] 3. Can `diffthread view` also open a saved Walkthrough, for example one made by the workflow that flagged the pull request? Not in this epic — **Blocks the technical design:** No
- [x] 4. Where are the reviewed marks (R10) kept, given that the reviewed repo is never written to? Only in the open page — **Blocks the technical design:** No
- [x] 5. How big is a "big change", which opens with boxes? One whose map doesn't fit at 60 % in the room that the map has in the reviewer's window when it is first shown, without the code panel, with every box opened, compact and with its lines. From 2026-12-24 to 2026-12-27: one whose compact cards don't all fit there. Before: more than 20 cards, with stories closed — **Blocks the technical design:** No

## Readiness checklist

Signed off by the user, not by Claude. When every item is ticked and signed off, Status becomes `Signed Off`.

- [x] What and why are clear
- [x] Requirements are numbered and tagged
- [x] Scope is bounded
- [x] The visual concept is agreed
- [x] Decisions are recorded
- [x] Risks and feasibility worries are named
- [x] No open question blocks the technical design

**Signed off:** 2026-12-15, again on 2026-12-24 with R2, R6, R16, D4 and D8 changed, on 2026-12-25 with R8 and R9 changed, and on 2026-12-27 with R2, R6, R10, R13, D6 and D8 changed, R16 dropped and R17 new, on 2026-12-28 with R17 changed, on 2026-12-30 with R2, R6, D8 and open question 5 changed, and on 2026-12-31 with D8 changed

## Change Log

| Date       | Who                       | Change                                                                                                                                                                                                                                                                                        |
| ---------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Created                                                                                                                                                                                                                                                                                       |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Signed off, with the visual concept. Requirement numbers are now fixed. Four open questions remain, none blocking the technical design. The docs copy waits until DT-015 (#24) is merged                                                                                                      |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Technical design started (draft) and docs copy written, now that DT-015 (#24) is merged                                                                                                                                                                                                       |
| 2026-12-15 | Jj Van Stone (jjvanstone) | From the technical design: R10 marks last only while the page is open, because DiffThread writes only to temporary folders, and R11 is worded by what a test imports. Open questions 2 to 5 settled. Waiting for the new sign-off                                                             |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Signed off again with the R10 and R11 changes                                                                                                                                                                                                                                                 |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Epic EP-002 (#44) created                                                                                                                                                                                                                                                                     |
| 2026-12-24 | Jj Van Stone (jjvanstone) | A new map, from the layout trial DT-035 (#83): R2, R6, R16, D4 and D8 changed, with the text on the map, two risks and open questions 1 and 5. Signed off again. The page works the old way until its stories are built                                                                       |
| 2026-12-25 | Jj Van Stone (jjvanstone) | From the review of DT-035 (#83): R8 and R9 changed, because the small cards of the new map have room for short words only. Agreed by Jj in that review                                                                                                                                        |
| 2026-12-26 | Jj Van Stone (jjvanstone) | A link to the design system, which Jj approved with DT-046 (#95). No requirement or decision changed                                                                                                                                                                                          |
| 2026-12-27 | Jj Van Stone (jjvanstone) | From three rounds on a page to press: two views, boxes that open in two ways, marks on the map, no map by folder, and nothing that jumps. R2, R6, R10, R13, R16, D6, D8 and open question 5 changed, and R17 is new. Signed off again. The page works the old way until its stories are built |
| 2026-12-28 | Jj Van Stone (jjvanstone) | From trying DT-056 (#107): R17 says what stays when a box opens or closes, with [0110 A box that opens keeps its title in place](../decisions/0110-a-box-that-opens-keeps-its-title-in-place.md). Jj agreed to the exact sentence                                                             |
| 2026-12-30 | Jj Van Stone (jjvanstone) | From DT-067 (#211): R2, D8 and open question 5 ask in the reviewer's own window whether the boxes start open, and R6 and two sentences say "references" in place of "uses". Jj agreed to the exact sentences                                                                                  |
| 2026-12-31 | Jj Van Stone (jjvanstone) | Out of scope no longer names opening a pull request from its GitHub link: DT-063 (#198) does that. The maintainer agreed to the exact sentence                                                                                                                                                |
| 2027-01-01 | Jj Van Stone (jjvanstone) | D7 is confirmed on six real changes, DT-042 (#91), and the risk about common warnings says what was found. The maintainer decided it. No requirement changed                                                                                                                                  |
