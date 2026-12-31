# DiffThread — Project Guidelines

## Core Philosophies

### Deterministic

No LLM anywhere in the analysis pipeline. The graph, grouping, and
ordering come only from static analysis via the TypeScript compiler
(ts-morph). Same input, same output, always.

- Never introduce non-determinism into pipeline code: no `Date.now()` or
  `Math.random()` in `packages/core/src/pipeline/`, no relying on
  `Map`/`Set` iteration order for output ordering — sort explicitly with
  a documented tie-break instead.
- An LLM may read a `Walkthrough` later (M4, MCP server) — it must never
  produce one.

### Honest about gaps

A call or reference that can't be resolved statically (dependency
injection, callbacks, event emitters, dynamic property access) becomes an
`Edge` with `resolved: false` and a `reason`. Never guessed, never
silently dropped — it always surfaces in `Walkthrough.unresolvedEdges`.
Two scoped exceptions: gaps inside unchanged context code are not listed
(DECISIONS.md, "Gaps in unchanged context are not reported"), nor are uses
of plain data fields, lookups and `any` values (DECISIONS.md, "Uses of
properties, accessors and enums").

### Human-first

The output is for a person reviewing a PR. When readability and graph
completeness trade off against each other, readability wins — e.g. a
symbol shared by several stories renders once, not once per story.

### Simplicity over cleverness

No premature abstractions. No feature flags or backwards-compat shims
unless explicitly needed. Solve the current milestone's problem, not the
hypothetical future one — M1 is the make-or-break milestone and still has
open stories; M2, the local web UI (EP-002), has started alongside it; M3
and M4 are not being built yet.

---

## Stack Reference

| Concern                 | Technology                                                              |
| ----------------------- | ----------------------------------------------------------------------- |
| Language                | TypeScript (strict), Node 20.19+, 22.12+ or 24+                         |
| Workspace               | pnpm workspaces, plain `pnpm -r` (no Turborepo)                         |
| Compiler/checker access | ts-morph                                                                |
| Angular templates       | `@angular/compiler`, exact pin, bundled (never the reviewed repo's)     |
| Diff parsing            | `diff` (jsdiff) — VCS-agnostic, see ARCHITECTURE.md#vcs-boundary        |
| VCS                     | git, via `@diffthread/vcs-git` (the only package that knows git exists) |
| CLI parsing             | commander                                                               |
| Web page                | Vite + React (`packages/web`), shipped inside the `diffthread` package  |
| Opening the browser     | `open`                                                                  |
| Tests                   | Vitest; jsdom + Testing Library for the page                            |
| Browser test            | Playwright + axe (`pnpm test:e2e`, ubuntu only)                         |
| Lint/format             | ESLint + Prettier                                                       |
| CI                      | GitHub Actions (ubuntu + windows, both required; browser job on ubuntu) |
| Releases                | Changesets                                                              |

---

## Project Structure

```
packages/
  vcs-git/   # git adapter — worktree checkout, raw diff text
  core/      # data model (types/), analysis pipeline (pipeline/), shared pure helpers (util/). No CLI or UI code.
  cli/       # npm name "diffthread" — composition root (injects vcs-git into core), commander, Walkthrough formatting and `diffthread view` (its local server, opening the browser). No analysis logic.
  web/       # the page `diffthread view` serves (Vite + React); private, copied into the CLI package by its build
fixtures/    # base/head TS source pairs, one per pipeline scenario, with walkthrough.json/.txt snapshots
docs/        # ARCHITECTURE.md (the overview; each package has its own beside its code), USAGE.md (the guide for users), ROADMAP.md, REVIEWING.md, DECISIONS.md (the index of decisions/), decisions/ (one record per decision, archive/), designs/ (signed-off designs)
.ai/         # gitignored; holds only scratch/
  scratch/   # local working files: check results, pulled issue bodies, review snapshots, manual test steps, notes
.claude/     # agents/ (project reviewers)
```

Epics, tickets and plans are GitHub issues on the
[DiffThread Project board](https://github.com/orgs/arvanter/projects/1),
not files in the repo.

### What goes in which document

Details are in one place. A readme or the overview may sum them up in a
line, with a link.

- **`docs/ARCHITECTURE.md`, the overview:** what each package does, how
  they work together and why. The test for a paragraph: do you need it to
  understand how the packages work together? If not, it goes in the
  document of its package.
- **`packages/<name>/ARCHITECTURE.md`:** how that package works inside and
  why, the rules for its code, and how it is tested. Not what the code or
  a test already says itself.
- **A readme:** what this is, how to install, run or build it, and where
  to read more. No implementation detail.
- **`docs/USAGE.md`:** what someone who uses DiffThread has to know: the
  options, the output, what the page can do, the limits and the exit
  codes.
- **`CONTRIBUTING.md`:** how to set up, work on and release the project.
- **A decision record in `docs/decisions/`:** a choice between real
  options, with the reason and what was rejected. Other documents name the
  record and don't repeat it.

### How to write in them

There is no limit on the length of a document, only on how detailed it is.

- **Write it down** when it is a reason, a rule for the code, a promise
  between parts, a trap, or something the code can't show, such as how
  several files work together or what a test doesn't see.
- **Leave it out** when a name, a type, a constant or the title of a test
  already says it. When a decision record or a signed-off design says it,
  link to that.
- **Change the text that is there.** Don't add a paragraph for each
  ticket. A document says how things are now, not how they came to be.
- **Correct what your change makes untrue,** in the same change, and
  shorten older text that you touch when it is more detailed than this.
- **Keep a fact and its reason together,** in as few words as they need.
  Name a file only when a reader should start there or the sentence is
  about it.
- **A ticket or plan asks for text in a document only when this change
  needs it there,** and names the document by the rules above. "The README
  says ..." is not a standard criterion.

---

## Planning Workflow

Every design, epic, ticket and plan is a GitHub issue on the board. The
workflow needs no particular tool: `CONTRIBUTING.md` ("How work is tracked"
and "Workflow") says how each stage is done, and `docs/REVIEWING.md` what a
review looks for.

| Stage     | When to use                                                                               |
| --------- | ----------------------------------------------------------------------------------------- |
| Design    | Brainstorm what to build and why, before an epic: a `[DS-NNN] Design:` issue              |
| Epic      | Large body of work spanning multiple stories: an `[EP-NNN] Epic:` issue                   |
| Ticket    | A tracked unit of work (Feature, Story, Task, Bug, Spike): a `[DT-NNN]` issue             |
| Plan      | The approach for a ticket: a `plan` sub-issue of the ticket                               |
| Implement | Carry out the plan, on the ticket's own branch                                            |
| Review    | Mandatory gate after implementing: four reviewers, then fixes                             |
| Close-out | After the PR merges: mark the ticket done, close a finished epic, clear its scratch files |

### Workflow order

```
design → epic → ticket (Feature) → plan (stories) → ticket (Story) → implement → review
```

- Designs, epics and Features are optional for small standalone work.
- A plan is optional: skip it when the ticket's acceptance criteria are
  clear and the implementation has no significant unknowns.
- A ticket is done only when its PR merges. Before that, its acceptance
  criteria must pass and the review gate must pass on the local change,
  before anything is committed. While the PR is open the ticket is
  `In Review`. The PR description starts `Closes #{ticket} · Closes #{plan}`,
  so merging closes both; the close-out then commits nothing.
- Ticket IDs use the `DT-` prefix (`DT-001`, `DT-002`, ...); epic IDs use
  `EP-` (`EP-001`); design IDs use `DS-` (`DS-001`). Issue titles start with the ID in brackets.

### Issue lifecycle

| Artefact | Created as       | Moves to In Progress when...         | Done when...                                     |
| -------- | ---------------- | ------------------------------------ | ------------------------------------------------ |
| Design   | Open, board Todo | Its epic moves to In Progress        | Its epic is done → closed, board Done            |
| Epic     | Open, board Todo | First story starts being implemented | All stories done → closed, board Done            |
| Ticket   | Open, board Todo | Work on it begins                    | Its PR merges (`Closes #N`) → closed, board Done |
| Plan     | Open, board Todo | Work on it begins                    | Its PR merges (`Closes #N`) → closed, board Done |

Between the review gate and the merge, the ticket stays open and In
Progress with `Status: In Review` in its body (its plan
`Reviewed — Pending Merge`). Cancelled and out-of-date items are closed as
not planned.

A status change updates the body's `**Status:**` and `**Updated:**` lines and
the board column together. Never leave an issue with a board column and a
`Status` line that disagree.

### Branch strategy

Open a PR against `main` for every change — no direct pushes to `main`.
GitHub refuses them, and blocks a merge until every required CI check has
passed. The checks are required by job name: renaming, splitting, adding or
removing a job or shard in `ci.yml` means updating the rule too (`CONTRIBUTING.md`,
"Branching").
Name a ticket branch `{type}/{id}-{slug}` (`CONTRIBUTING.md`, "Branching").
Create ticket branches with no upstream
(`git switch --no-track -c <branch> origin/main`) and push them by name
(`git push -u origin <branch>`), never with a bare `git push`: a branch
that tracks `main` pushes straight to it. Nothing is committed or pushed
before the review gate passes, and never without asking first.

Open the PR only when it is ready for review: the review gate has passed,
every check is green locally, and nothing in it, or in a PR it builds on,
waits for an answer. No draft PRs. Until then the branch is pushed without a
PR, which starts no CI, and its compare view shows the change. Every push to
an open PR runs all of CI, so later changes to it go out in one push.

### Commit message format

[Conventional Commits](https://www.conventionalcommits.org/):
`type(scope): description` — `scope` is the ticket ID in lowercase when
the change maps to one (e.g. `dt-012`), a short area name otherwise
(e.g. `ci`, `deps`). Imperative mood, lowercase, no trailing period.
Always a single line, with no body and no `Co-Authored-By` or other tool
attribution.

### Review Gate (mandatory after every implementation)

Four reviewers look at the change in parallel: a QA Auditor (every
acceptance criterion), an Adversarial Engineer, an Architecture & Convention
Guard, and the project's **Determinism Auditor**
(`.claude/agents/determinism-auditor.md`: unstable sort order, `Map`/`Set`
iteration-order leaks, `Date.now()`/`Math.random()` in pipeline code,
floating hunk-matching heuristics). `docs/REVIEWING.md` lists the failures
to hunt for, the severities and what to try by hand.

Then fix what they found, asking first only about what is the maintainer's
to decide (always for a change under `packages/core/src/types/` or
`packages/vcs-git/`), and list every fix so it can be undone. The gate runs
on the local, uncommitted change; only after it passes is the work committed
and the PR opened, with the ticket `In Review`.

---

## Coding Conventions

- **TypeScript strict** everywhere, plus `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`. No `any`.
- **Comments: none by default.** Names, types and tests carry the meaning.
  - **Allowed:** a short doc comment on exported API that tells an outside
    consumer something the types can't, such as the Walkthrough JSON
    contract, the `VcsAdapter` contract, or an option's default. Also the
    reason on an `eslint-disable`.
  - **Not allowed:** narration, restating the code, history ("moved from
    DT-007"), ticket references, TODOs, and internal reasoning. Design
    reasoning goes in an architecture document or a decision record ("What
    goes in which document"), and notes for future work go in the relevant
    ticket or epic.
- **Lint enforces readability and determinism** (`eslint.config.js`).
  - **Rule sets:** typescript-eslint's strict and stylistic type-checked
    sets.
  - **Size limits:** functions of at most 60 lines, complexity at most 10,
    nesting at most 3, at most 3 parameters (tests are exempt from the size
    limits).
  - **Explicit types:** functions declare their return types.
  - **Spacing:** a blank line after a group of declarations, around
    blocks, and before `return`/`throw`. `pnpm exec eslint . --fix` adds
    them.
  - **Determinism in core:** no `Date`, `Math.random()` or
    `localeCompare`, and no `sort()` without a comparator.
  - **Determinism in places and lines:** the same, and nothing that
    depends on a language, in `packages/web/src/map/boxes/`,
    `map/fit-text.ts`, `map/layout.ts`, `map/movement/curve.ts`,
    `map/movement/pieces.ts`, `map/pick/line-words.ts` and the files of
    `model/` that groups and lines come from. Of `Math` only `abs`,
    `ceil`, `floor`, `max`, `min`, `round`, `sign` and `trunc`. A new file
    that works out groups, places or lines is added to that block of
    `eslint.config.js`.
  - **Text only in the page:** no raw HTML rendering in
    `packages/web/src` (`dangerouslySetInnerHTML`, `innerHTML`,
    `document.write` and the like; DECISIONS.md, "Local server for
    `diffthread view`").
  - **Only core's types in the page:** `packages/web/src` imports core
    through `@diffthread/core/types` and nothing else (DECISIONS.md, "The
    page imports only core's types").
  - **Exceptions:** when a rule is wrong for a line, disable it there with
    a comment saying why. Don't loosen the config.
- **One file per pipeline stage** (`packages/core/src/pipeline/`), **one
  file per data-model concept** (`packages/core/src/types/`). A barrel
  `index.ts` per directory; don't fold a second concept into an existing
  file. A stage may have private helper files next to it in `pipeline/`
  (e.g. `checkout-resolution.ts` for `load-projects.ts`); they are not
  exported from the pipeline barrel. A helper shared by more than one
  stage that can't go in `util/` (it uses ts-morph or isn't pure, e.g.
  `next-turn.ts`) also stays in `pipeline/` outside the barrel, and
  `packages/core/ARCHITECTURE.md` names the stages that share it.
- **`packages/core/src/util/`** holds pure, dependency-free helpers used by
  more than one stage (no ts-morph, no core types). One file per helper, a
  barrel `index.ts`, not re-exported from the package root.
- **ESM + `NodeNext`** — relative imports need an explicit `.js`
  extension even though source files are `.ts`.
- **The VCS boundary is enforced, not just conventional** — nothing under
  `packages/core/src/pipeline/` past `parse-diff.ts` may import from
  `@diffthread/vcs-git` or reference git-specific concepts.
- **Fixed sets of values are named constants, not repeated strings.**
  Declare the set once as an `as const` object and derive its type from
  it (see `UnattributedReason` in
  `packages/core/src/pipeline/unattributed-reason.ts`); code refers to
  the values through the constant (`UnattributedReason.notInProject`),
  never by retyping the string. No TypeScript `enum`: the
  Walkthrough JSON carries the plain strings. Clean up as you go: a change
  that touches code using raw strings for such a set converts that code.
- **Optional fields under `exactOptionalPropertyTypes`** — never assign
  `undefined` to an optional property directly; spread the key in only
  when the value is defined (see `resolveRevisions` in
  `packages/core/src/pipeline/resolve-revisions.ts` for the pattern).
- **Walkthrough JSON is a versioned contract** — bump `SCHEMA_VERSION`
  (`packages/core/src/types/schema-version.ts`) on any breaking change to
  a type under `packages/core/src/types/` that is reachable from
  `Walkthrough`. Runtime-only types (`VcsAdapter`, `ResolvedRevisions`)
  are exempt. No wall-clock or per-run fields in the Walkthrough, ever —
  see DECISIONS.md, "No run-dependent data in the Walkthrough".
- **Data model diagram** — `docs/data-model.html` is the visual map of
  the types in `packages/core/src/types/`, published as a claude.ai
  artifact at <https://claude.ai/artifact/8nPHidFFBXFRorHJL4SPmF>. Any
  change to those types (fields, unions, runtime-only types) updates the
  HTML in the same PR. A maintainer republishes the HTML to that same
  URL before the PR opens; never publish it to a new URL.
- **Fixtures are plain `base/`/`head/` folders, no committed `.git`** —
  see `fixtures/README.md`. Real git history is built at test time by
  `packages/core/test/helpers/build-fixture-repo.ts`. Fake installed
  packages go in a fixture's `installed/` folder (never a committed
  `node_modules`), which the helper copies into the built repo's
  `node_modules`. Every fixture also holds its `walkthrough.json` and
  `walkthrough.txt` end-to-end snapshots; a new fixture needs both and an
  entry in `packages/cli/test/fixture-walkthroughs.test.ts`.

- **Never name the private repos the tool is measured on**, or give
  anything that identifies them, in a file, an issue, a PR or a commit
  message. Call them "repo A", "repo B" and so on.

- **Working files go in `.ai/scratch/`**, never in a system temp
  directory. This covers check results, pulled issue bodies, review
  snapshots, manual test steps, notes, and throwaway probes. All of `.ai/`
  is gitignored and excluded from lint, so nothing in it is committed. Name files after the ticket where one
  applies (e.g. `.ai/scratch/DT-001a-manual-test.md`). Test code that needs a
  real temp directory at runtime (e.g. `buildFixtureRepo`) still uses
  `os.tmpdir()`.

See `docs/DECISIONS.md` for the resolved decisions: it is the index of the
decision records in `docs/decisions/`, one record per decision, and says
how to add one. See `docs/ARCHITECTURE.md` for the architecture this all
serves.
