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
  core/      # data model + analysis pipeline. No CLI or UI code.
  cli/       # npm name "diffthread" — commander + Walkthrough formatting
  web/       # M2 placeholder, not implemented
fixtures/    # base/head TS source pairs, one per pipeline scenario
docs/        # ARCHITECTURE.md, ROADMAP.md, DECISIONS.md
.ai/         # epics, tickets, plans
.claude/     # commands, templates
scripts/     # dt-transition.sh
```

See `docs/ARCHITECTURE.md` for how the packages depend on each other and
why the boundaries are drawn where they are.

---

## Planning Workflow

| Command      | When to use                                                                               |
| ------------ | ----------------------------------------------------------------------------------------- |
| `/architect` | Large body of work spanning multiple stories — creates an epic in `.ai/epics/pending/`    |
| `/ticket`    | Create a tracked unit of work (Story, Task, Bug, Spike) — saves to `.ai/tickets/pending/` |
| `/plan`      | Create an implementation plan for a ticket — saves to `.ai/plans/pending/`                |
| `/implement` | Execute an existing plan from `.ai/plans/`                                                |
| `/review`    | Mandatory gate after `/implement` — 4 parallel reviewers, then issue-by-issue triage      |

### Workflow order

```
/architect  →  /ticket       →  /plan       →  /ticket        →  /implement  →  /review
(epic)         (Feature/DT-X)   (stories)      (Story/DT-X)      (code)         (gate)
```

- Epics and Features are optional for small standalone work.
- `/plan` is optional — skip it when the ticket's acceptance criteria are
  clear and the implementation has no significant unknowns.
- A ticket is not done until its acceptance criteria pass **and** the
  review gate passes.
- Ticket IDs use the `DT-` prefix (`DT-001`, `DT-002`, ...).

### File lifecycle

| Artefact | Created in | Moves to `in-progress/` when...      | Moves to done when...             |
| -------- | ---------- | ------------------------------------ | --------------------------------- |
| Epic     | `pending/` | First story starts being implemented | All stories done → `completed/`   |
| Ticket   | `pending/` | `/implement` begins                  | Review gate passes → `done/`      |
| Plan     | `pending/` | `/implement` begins                  | Review gate passes → `completed/` |

Always move files with `scripts/dt-transition.sh <ID> <status>` — it
updates the `Status`/`Updated` header fields atomically with the move.
Never leave a file in the wrong folder or with a stale `Status` field.

### Branch strategy

Open a PR against `main` for every change — no direct pushes to `main`.

### Commit message format

[Conventional Commits](https://www.conventionalcommits.org/):
`type(scope): description` — `scope` is the ticket ID in lowercase when
the change maps to one (e.g. `dt-012`), a short area name otherwise
(e.g. `ci`, `deps`). Imperative mood, lowercase, no trailing period.

### Review Gate (mandatory after every `/implement`)

`/review` spins up four parallel reviewers — QA Auditor, Adversarial
Engineer, Architecture & Convention Guard, and a **Determinism Auditor**
(checking for unstable sort order, `Map`/`Set` iteration-order leaks,
`Date.now()`/`Math.random()` in pipeline code, floating hunk-matching
heuristics) — then triages findings one-by-one with the user before the
ticket closes. See `.claude/commands/review.md`.

---

## Coding Conventions

- **TypeScript strict** everywhere, plus `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes`. No `any`.
- **One file per pipeline stage** (`packages/core/src/pipeline/`), **one
  file per data-model concept** (`packages/core/src/types/`). A barrel
  `index.ts` per directory; don't fold a second concept into an existing
  file.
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
  a type under `packages/core/src/types/`.
- **Fixtures are plain `base/`/`head/` folders, no committed `.git`** —
  see `fixtures/README.md`. Real git history is built at test time by
  `packages/core/test/helpers/build-fixture-repo.ts`.

See `docs/DECISIONS.md` for the full resolved-decision log and
`docs/ARCHITECTURE.md` for the architecture this all serves.
