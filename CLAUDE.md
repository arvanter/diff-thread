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

### Human-first

The output is for a person reviewing a PR. When readability and graph
completeness trade off against each other, readability wins — e.g. a
symbol shared by several stories renders once, not once per story.

### Simplicity over cleverness

No premature abstractions. No feature flags or backwards-compat shims
unless explicitly needed. Solve the current milestone's problem, not the
hypothetical future one — M1 is the make-or-break milestone; M2+ are not
being built yet.

---

## Stack Reference

| Concern                 | Technology                                                              |
| ----------------------- | ----------------------------------------------------------------------- |
| Language                | TypeScript (strict), Node 20+                                           |
| Workspace               | pnpm workspaces, plain `pnpm -r` (no Turborepo)                         |
| Compiler/checker access | ts-morph                                                                |
| Diff parsing            | `diff` (jsdiff) — VCS-agnostic, see ARCHITECTURE.md#vcs-boundary        |
| VCS                     | git, via `@diffthread/vcs-git` (the only package that knows git exists) |
| CLI parsing             | commander                                                               |
| Tests                   | Vitest                                                                  |
| Lint/format             | ESLint + Prettier                                                       |
| CI                      | GitHub Actions (ubuntu + windows, both required)                        |
| Releases                | Changesets                                                              |

---

## Project Structure

```
packages/
  vcs-git/   # git adapter — worktree checkout, raw diff text
  core/      # data model (types/), analysis pipeline (pipeline/), shared pure helpers (util/). No CLI or UI code.
  cli/       # npm name "diffthread" — composition root (injects vcs-git into core), commander + Walkthrough formatting
  web/       # M2 placeholder, not implemented
fixtures/    # base/head TS source pairs, one per pipeline scenario
docs/        # ARCHITECTURE.md, ROADMAP.md, DECISIONS.md
.ai/         # epics, tickets, plans (internal; moves to a public board before launch, see ROADMAP.md)
  scratch/   # gitignored local working files: review snapshots, manual test steps, notes
.claude/     # workflow.md (dev-workflow config), agents/ (project reviewers), settings
scripts/     # dt-transition.sh (manual status moves for contributors without the plugin)
```

See `docs/ARCHITECTURE.md` for how the packages depend on each other and
why the boundaries are drawn where they are.

---

## Planning Workflow

The workflow commands come from the `wf@dev-workflow` plugin (enabled in
`.claude/settings.json`). Everything DiffThread-specific they need — checks,
Non-negotiables, Conventions, Failure modes, extra reviewers, close-out
steps — lives in `.claude/workflow.md`; keep that file in step with this one.

| Command         | When to use                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------- |
| `/wf:architect` | Large body of work spanning multiple stories — creates an `EP-NNN` epic in `.ai/epics/pending/` |
| `/wf:ticket`    | Create a tracked unit of work (Story, Task, Bug, Spike) — saves to `.ai/tickets/pending/`       |
| `/wf:plan`      | Create an implementation plan for a ticket — saves to `.ai/plans/pending/`                      |
| `/wf:implement` | Execute an existing plan from `.ai/plans/`, on the ticket's own branch                          |
| `/wf:review`    | Mandatory gate after `/wf:implement` — parallel reviewers, then issue-by-issue triage           |
| `/wf:next`      | Flag stuck items, rank the backlog, pick the next ticket                                        |

### Workflow order

```
/wf:architect → /wf:ticket → /wf:plan → /wf:ticket → /wf:implement → /wf:review
(epic)          (Feature)    (stories)  (Story)      (code)          (gate)
```

- Epics and Features are optional for small standalone work.
- `/plan` is optional — skip it when the ticket's acceptance criteria are
  clear and the implementation has no significant unknowns.
- A ticket is done only when its PR merges. Before that, its acceptance
  criteria must pass and the review gate must pass on the local change,
  before anything is committed. While the PR is open the ticket is
  `In Review`; the move to done is the PR's last commit, added when the PR
  is ready to merge.
- Ticket IDs use the `DT-` prefix (`DT-001`, `DT-002`, ...); epic IDs use
  `EP-` (`EP-001-m1-cli-walkthrough.md`).

### File lifecycle

| Artefact | Created in | Moves to `in-progress/` when...      | Moves to done when...                                     |
| -------- | ---------- | ------------------------------------ | --------------------------------------------------------- |
| Epic     | `pending/` | First story starts being implemented | All stories done → `completed/`                           |
| Ticket   | `pending/` | `/implement` begins                  | PR ready to merge → `done/`, as the PR's last commit      |
| Plan     | `pending/` | `/implement` begins                  | PR ready to merge → `completed/`, as the PR's last commit |

Between the review gate and the merge, the ticket stays in `in-progress/`
with `Status: In Review` (its plan `Reviewed — Pending Merge`).

Always move files with a transition script — the `/wf` commands use the
plugin's `transition.sh`; by hand, use `scripts/dt-transition.sh <ID> <status>`.
Both update the `Status`/`Updated` header fields atomically with the move.
Never leave a file in the wrong folder or with a stale `Status` field.

### Branch strategy

Open a PR against `main` for every change — no direct pushes to `main`.
Create ticket branches with no upstream
(`git switch --no-track -c <branch> origin/main`) and push them by name
(`git push -u origin <branch>`), never with a bare `git push`: a branch
that tracks `main` pushes straight to it. Nothing is committed or pushed
before the review gate passes, and never without asking first.

### Commit message format

[Conventional Commits](https://www.conventionalcommits.org/):
`type(scope): description` — `scope` is the ticket ID in lowercase when
the change maps to one (e.g. `dt-012`), a short area name otherwise
(e.g. `ci`, `deps`). Imperative mood, lowercase, no trailing period.

### Review Gate (mandatory after every `/wf:implement`)

`/wf:review` spins up four parallel reviewers — the plugin's QA Auditor,
Adversarial Engineer and Architecture & Convention Guard, plus the
project's **Determinism Auditor** (`.claude/agents/determinism-auditor.md`:
unstable sort order, `Map`/`Set` iteration-order leaks,
`Date.now()`/`Math.random()` in pipeline code, floating hunk-matching
heuristics) — then triages findings one-by-one with the user. It runs on
the local, uncommitted change; only after it passes is the work committed
and the PR opened, with the ticket `In Review`. When the PR is ready to
merge, `/wf:review {ID}` adds the move to done as the PR's last commit.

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
    reasoning goes in `docs/` (ARCHITECTURE.md, DECISIONS.md), and notes
    for future work go in the relevant ticket or epic.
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
  - **Exceptions:** when a rule is wrong for a line, disable it there with
    a comment saying why. Don't loosen the config.
- **One file per pipeline stage** (`packages/core/src/pipeline/`), **one
  file per data-model concept** (`packages/core/src/types/`). A barrel
  `index.ts` per directory; don't fold a second concept into an existing
  file. A stage may have private helper files next to it in `pipeline/`
  (e.g. `checkout-resolution.ts` for `load-projects.ts`); they are not
  exported from the pipeline barrel.
- **`packages/core/src/util/`** holds pure, dependency-free helpers used by
  more than one stage (no ts-morph, no core types). One file per helper, a
  barrel `index.ts`, not re-exported from the package root.
- **ESM + `NodeNext`** — relative imports need an explicit `.js`
  extension even though source files are `.ts`.
- **The VCS boundary is enforced, not just conventional** — nothing under
  `packages/core/src/pipeline/` past `parse-diff.ts` may import from
  `@diffthread/vcs-git` or reference git-specific concepts.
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
  HTML in the same PR. The `/wf:review` gate republishes the HTML to that same
  URL before the PR opens; never publish it to a new URL.
- **Fixtures are plain `base/`/`head/` folders, no committed `.git`** —
  see `fixtures/README.md`. Real git history is built at test time by
  `packages/core/test/helpers/build-fixture-repo.ts`. Fake installed
  packages go in a fixture's `installed/` folder (never a committed
  `node_modules`), which the helper copies into the built repo's
  `node_modules`.

- **Working files go in `.ai/scratch/`**, never in a system temp
  directory. This covers review snapshots, manual test steps, notes, and
  throwaway probes. The folder is gitignored and excluded from lint, so
  nothing in it is committed. Name files after the ticket where one
  applies (e.g. `.ai/scratch/DT-001a-manual-test.md`). Test code that needs a
  real temp directory at runtime (e.g. `buildFixtureRepo`) still uses
  `os.tmpdir()`.

See `docs/DECISIONS.md` for the full resolved-decision log and
`docs/ARCHITECTURE.md` for the architecture this all serves.
