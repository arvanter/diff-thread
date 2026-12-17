# Design: Web UI for understanding a change

**ID:** `DS-001`
**Status:** `Signed Off`
**Epic:** EP-002 (#73)
**Earlier epics:** None
**Technical design:** `docs/designs/DS-001-web-ui-for-understanding-a-change-technical.md`
**Docs copy:** `docs/designs/DS-001-web-ui-for-understanding-a-change.md`
**Author:** Jj Van Stone (jjvanstone)
**Created:** 2026-12-15
**Updated:** 2026-12-15

---

## Summary

A local web page, opened with `diffthread view`, that shows a change as a map of connected cards the reviewer can skim and then zoom into, down to the code. It is for engineers who have to understand and judge code that AI tools wrote, without relying on another AI to explain it. This is milestone M2 in `docs/ROADMAP.md`.

## What we're building

You run `diffthread view` on a change and a page opens in your browser. It starts with a summary: how big the change is, what its stories are, and which parts carry risk markers. Formatting, lockfiles and tests are set aside but still counted.

You see a map of the changes, which you can explore in a logical order. You can see the changes at a high level and then zoom in for more detail. Items are displayed as cards that contain details of the changes. When a card is selected, its path is highlighted, and its code changes or details open beside the map, along with the surrounding context. Anything DiffThread couldn't work out is shown in its own section, and gaps are shown with their reasons.

The page never says whether the change is good. It shows the facts and the connections, and the person decides.

## Why

### The problem

AI tools now write code faster than people can understand it. When a change is flagged as risky, an engineer has to judge code that possibly no person wrote or has fully read. Pull requests carry a lot of noise, and a wall of diffs in file order makes them slow to understand and easy to wave through. DiffThread already works out a logical reading order, which read naturally on six real changes (DT-008 (#65)), but its only readable output is dense terminal text.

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

| #   | Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Tag          | Delivered by |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------ |
| R1  | Overview first: the first screen shows how big the change is, its stories, and where the risk markers are                                                                                                                                                                                                                                                                                                                                                                                           | must-have    |              |
| R2  | A map of the whole change: changed code appears as connected cards in a logical order, and the reviewer can drag the map around and zoom between a high-level view and the details, as in a design canvas. A button switches all cards between compact and detailed, and zooming never changes that. A legend explains its marks and colors. On a big change, stories start closed, each showing its name, size and warnings, and the reviewer opens the ones they want; a small change opens fully | must-have    |              |
| R3  | Noise set aside: formatting, lockfiles, generated files and tests stay out of the main flow, but are counted and can be opened                                                                                                                                                                                                                                                                                                                                                                      | must-have    |              |
| R4  | Risk markers: cards show facts that can be checked against the code (such as a changed signature whose callers did not change, or code used in many places), and the reviewer can filter by them. Only three facts count as a warning and mark the card as such: callers not updated, a circular dependency, and a gap. The page says that code without a warning can still have bugs                                                                                                               | must-have    |              |
| R5  | Code in place: selecting a card opens its before and after code beside the map, without losing the reviewer's place. The code panel can be resized and opened full screen                                                                                                                                                                                                                                                                                                                           | must-have    |              |
| R6  | Follow a path: selecting a story highlights its whole path; selecting a card or link highlights what it connects to, including any unchanged code in between. The rest is dimmed, and the exact lines behind the link are brought into view and highlighted. A link is shown at every place a symbol is used, and one that comes from an unchanged line is marked                                                                                                                                   | must-have    |              |
| R7  | Surrounding code: the reviewer can open the unchanged code around a change, including the functions that call it or that it calls                                                                                                                                                                                                                                                                                                                                                                   | must-have    |              |
| R8  | Honest gaps: anything DiffThread couldn't link or classify is shown in its own section, with the reason. On a card and in its code, a gap is labeled as a gap and names what couldn't be followed                                                                                                                                                                                                                                                                                                   | must-have    |              |
| R9  | Clear circular dependencies: a chip reading "circular dependency" appears only where the circle closes, with the full path written out (A → B → A). Selecting the chip highlights the whole circle in a different color from a normal path                                                                                                                                                                                                                                                          | must-have    |              |
| R10 | Track progress: the reviewer can mark cards as reviewed. The marks last while the page is open; keeping them for later is out of scope for now                                                                                                                                                                                                                                                                                                                                                      | nice-to-have |              |
| R11 | Untested changes: changed code that no changed test imports is marked, with a note that older tests may still cover it, and that importing a class counts for all its methods                                                                                                                                                                                                                                                                                                                       | nice-to-have |              |
| R12 | Jump to the editor: a piece of code can be opened in the reviewer's editor at the right line                                                                                                                                                                                                                                                                                                                                                                                                        | nice-to-have |              |
| R16 | Module view: the same map can be grouped by folder instead of by story, showing the links between folders. The reviewer can go up or down a folder level. The page says the view covers the change and the code near it, not the whole repo                                                                                                                                                                                                                                                         | nice-to-have |              |
| R13 | Stays quick on big changes: the largest change judged so far had 110 changed symbols in 33 stories                                                                                                                                                                                                                                                                                                                                                                                                  | quality need |              |
| R14 | Private and read-only: everything stays on the reviewer's machine, and the reviewed repo is never changed                                                                                                                                                                                                                                                                                                                                                                                           | quality need |              |
| R15 | Accessible: everything works by keyboard, and nothing relies on color alone                                                                                                                                                                                                                                                                                                                                                                                                                         | quality need |              |

## Scope

### In scope

- The `diffthread view` command, which opens the page on the reviewer's machine
- The same kind of change `diffthread analyze` handles today: committed changes in one TypeScript repo, on one tsconfig, Angular templates and styles included
- The overview, the map, the code panel, risk markers, path highlighting and the section for gaps
- The nice-to-haves (R10 to R12, and R16), only if they fit

### Out of scope

- AI chat about the change: a later epic. Nothing here should block an agent from reading the same facts
- Risk scores, or any verdict on whether the change is good (D1)
- Why a workflow flagged the pull request: DiffThread doesn't have that information, and it fits better with later workflow or GitHub work
- Writing review comments or approving pull requests: that stays in GitHub
- Opening a pull request from its GitHub link, or hosting the page for a team: the reviewer checks out the branch and runs the command locally
- Uncommitted changes: the main case is a flagged pull request, which is always committed, and this needs a change to the analysis as well as the page
- C#, and several repos or tsconfigs at once: already on the roadmap for later
- Editing code from the page: DiffThread is read-only
- Saving reviewed marks after the page is closed: may be looked at later

## Visual concept

- **Mockup (concept, not final):** [DiffThread web UI concept](https://claude.ai/artifact/WsBRJMBJoLV2v7PSXQB2md), made with Claude Design. It is private to its author until shared, and its sample change is invented

The look is calm and code-first: mostly neutral, with color used only where it means something (added, removed, risk, selected path, circular dependency), in light and dark. More themes may come later.

## Decisions

### D1 — How the page helps find risky changes

- **Options considered:** A — show checkable facts and let the person judge; B — give a risk score or ranking; C — no risk help in the first version
- **Chosen:** A
- **Why:** every marker can be checked against the code, so it can be trusted. A score's weights would be our guess, and a low score could make someone skip a real bug. C leaves out one of the main goals.

### D2 — Path highlighting is a must-have

- **Options considered:** A — must-have, including jumping to the exact lines; B — highlighting on the map is a must-have, jumping to the exact lines a nice-to-have; C — all nice-to-have
- **Chosen:** A
- **Why:** following the important paths is a main goal. The exact lines need DT-021 (#67), which records where each link sits in the code.

### D3 — The visual concept starts fresh

- **Options considered:** A — build on the earlier throwaway prototypes; B — start from the requirements alone
- **Chosen:** B
- **Why:** the prototypes were made to judge the story order, and should not steer the design.

### D4 — How much lights up when a card is selected

- **Options considered:** A — its direct neighbors, with a button for the full path; B — the full path straight away
- **Chosen:** B
- **Why:** the user wants the whole path visible at once. On a large change a busy card may light up most of the map, which is listed as a risk.

### D5 — Compact and detailed cards are a choice, not a zoom level

- **Options considered:** A — cards change from detailed to compact as the reviewer zooms out; B — a button switches between them, at any zoom
- **Chosen:** B
- **Why:** cards that change while zooming are distracting, and the reviewer should decide how much detail to see.

### D6 — What counts as a module

- **Options considered:** A — the folder, with a control to go up or down a level; B — the folder directly holding the file; C — Angular modules (`NgModule`)
- **Chosen:** A
- **Why:** it works in any TypeScript repo and can be built from the file paths already in the Walkthrough. B splits deeply nested projects into many tiny boxes. C needs new, Angular-only analysis. The view is a nice-to-have, so the first version can ship with stories only.

### D7 — Which facts count as a warning

- **Options considered:** A — only callers not updated, circular dependency and gap; B — any of the five facts; C — the reviewer picks
- **Chosen:** A
- **Why:** if most cards carry a warning, it tells the reviewer nothing: with B, 7 of the mockup's 12 cards had one. "Widely used" and "no test updated" stay as labels and filters. C is one more thing to set up before starting.

### D8 — How the map opens on a big change

- **Options considered:** A — stories start closed and are opened one by one; B — everything open; C — one story at a time
- **Chosen:** A
- **Why:** the largest real change had 110 pieces in 33 stories, too many to skim as cards. C loses the map of the whole change.

## Risks and unknowns

| Risk or unknown                                                                                  | Impact                                                                                                | Mitigation, or how we'll find out                                                                                                |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| The map is too crowded on a big change: the mockup has 12 cards, the largest real change had 110 | Skimming, the main goal, fails where it matters most                                                  | Stories start closed on a big change (D8); try the map on the six real changes from DT-008 (#65) before building the rest        |
| A busy card's full path lights most of a large map (D4)                                          | The highlight stops telling the reviewer anything                                                     | Check it on the same six changes; D4 can be reopened with that evidence                                                          |
| A reviewer reads "no warning" as "safe"                                                          | A real bug is waved through                                                                           | The page says that warnings are facts, not a verdict, that code without one can still have bugs, and it never shows an all-clear |
| Warnings are more common on real changes than in the mockup                                      | The mark stops standing out                                                                           | Count all five facts on the six real changes before settling D7                                                                  |
| Links are missing from the map (gaps, or reads not linked yet, DT-015 (#43))                     | A path looks complete when it isn't                                                                   | Gaps are shown with reasons (R8); DT-015 lands before the UI is judged                                                           |
| The page shows code from a change nobody has checked yet                                         | Text in that code could run in the page, or another website could read the code from the local server | Treat all code as plain text, and only answer requests from the page itself                                                      |
| It works on our own pull requests but not on AI-written ones, which may be larger or messier     | The main use case isn't met                                                                           | Judge it on real pull requests written with AI tools, as the success signals say                                                 |

## Feasibility worries

- **R6, exact lines:** these positions are not in the Walkthrough yet. DT-021 (#67) adds them, but links from Angular templates have no position.
- **R7, surrounding code:** the Walkthrough holds changed lines and the location of unchanged code, not its text, and the checkouts used for the analysis are temporary.
- **R2, drawing the map:** placing 100 or more cards with few crossing lines, and the same way every time, may be hard.
- **R4 and R7, callers:** the analysis limits how many callers and how many steps away it loads, so "used by" lists can be incomplete and must say so.
- **R11, untested changes:** a test imports a class, not one of its methods, so the marker may not be precise enough to trust.
- **R12, opening the editor:** each editor does this differently, and a web page can't start programs by itself.
- **R13, speed:** the analysis alone took 4 to 10 seconds on real changes, before the page can show anything.

## Open questions

- [x] 1. How does the map open on a big change, so it can still be skimmed? Stories start closed (D8) — **Blocks the technical design:** No longer
- [x] 2. How many uses make code "widely used"? Three, as in the mockup — **Blocks the technical design:** No
- [x] 3. Can `diffthread view` also open a saved Walkthrough, for example one made by the workflow that flagged the pull request? Not in this epic — **Blocks the technical design:** No
- [x] 4. Where are the reviewed marks (R10) kept, given that the reviewed repo is never written to? Only in the open page — **Blocks the technical design:** No
- [x] 5. How big is a "big change", where stories start closed? More than 20 cards to start with, adjusted on the six real changes — **Blocks the technical design:** No

## Readiness checklist

Signed off by the user, not by Claude. When every item is ticked and signed off, Status becomes `Signed Off`.

- [x] What and why are clear
- [x] Requirements are numbered and tagged
- [x] Scope is bounded
- [x] The visual concept is agreed
- [x] Decisions are recorded
- [x] Risks and feasibility worries are named
- [x] No open question blocks the technical design

**Signed off:** 2026-12-15

## Change Log

| Date       | Who                                       | Change                                                                                                                                                                                                                            |
| ---------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Created                                                                                                                                                                                                                           |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Signed off, with the visual concept. Requirement numbers are now fixed. Four open questions remain, none blocking the technical design. The docs copy waits until DT-015 (#43) is merged                                          |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Technical design started (draft) and docs copy written, now that DT-015 (#43) is merged                                                                                                                                           |
| 2026-12-15 | Jj Van Stone (jjvanstone) | From the technical design: R10 marks last only while the page is open, because DiffThread writes only to temporary folders, and R11 is worded by what a test imports. Open questions 2 to 5 settled. Waiting for the new sign-off |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Signed off again with the R10 and R11 changes                                                                                                                                                                                     |
| 2026-12-15 | Jj Van Stone (jjvanstone) | Epic EP-002 (#73) created                                                                                                                                                                                                         |
