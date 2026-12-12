# Contributing to DiffThread

## Principles first

Read the principles in `README.md` before proposing a change, especially
**deterministic** and **honest about gaps**. A PR that makes the pipeline
depend on an LLM call, or that silently guesses at an unresolvable edge
instead of recording it as unresolved, will be rejected regardless of how
well it otherwise works.

## Getting set up

You need Node 20.19+, 22.12+ or 24+, pnpm 9, and git on your `PATH`.

```bash
pnpm install
pnpm build        # packages resolve each other's types through dist/
pnpm typecheck
pnpm lint
pnpm test
pnpm format:check
```

## How work is tracked

All planning lives in [GitHub Issues](https://github.com/Stones-Projects/diffthread/issues),
on the [DiffThread Project board](https://github.com/orgs/Stones-Projects/projects/1).
Each issue body is a plain Markdown document with header fields
(`**Status:**`, `**Type:**`, `**Priority:**`, `**Epic:**`) at the top:

| Artefact | Issue title              | Labels                                    | Lives under                |
| -------- | ------------------------ | ----------------------------------------- | -------------------------- |
| Design   | `[DS-NNN] Design: Title` | `design`                                  | —                          |
| Epic     | `[EP-NNN] Epic: Title`   | `epic`                                    | —                          |
| Ticket   | `[DT-NNN] Title`         | `ticket`, `type:{type}`, `priority:{pri}` | its epic, as a sub-issue   |
| Plan     | `[DT-NNN] Plan: Title`   | `plan`                                    | its ticket, as a sub-issue |

- **Templates** are the dev-workflow plugin's
  [`templates/`](https://github.com/arvanter/dev-workflow/tree/main/templates)
  (`design.md`, `epic.md`, `ticket.md`, `plan.md`). Copy one into a new
  issue and fill it in.
- **Creating an issue by hand:** add the labels from the table above, add
  it to the board (Todo), and link it as a sub-issue of its parent (a
  ticket under its epic, a plan under its ticket).
- **Ticket IDs** use the `DT-` prefix, zero-padded: take the highest
  existing `DT-` number across all issues, open and closed, and add one
  (`DT-001`, `DT-002`, ...). A plan takes its ticket's ID; a ticket split
  into several plans gives them `DT-NNNa`, `DT-NNNb`, ...
- **Status** is the issue's open or closed state plus its column on the
  board: Todo (pending), In Progress, Done. The body's `**Status:**` line
  says the same, with more detail while a ticket is open (`In Review`,
  and `Reviewed — Pending Merge` for its plan).
- **Changing a status by hand:** edit the `**Status:**` line (and the
  `**Updated:**` date) in the issue body, and move its card to the matching
  board column, so the two never disagree.
  - When a ticket's PR opens, set the ticket to `In Review` and its plan to
    `Reviewed — Pending Merge`.
  - A merged PR closes its ticket and plan through `Closes #N` in its
    description, and the board moves them to Done by itself. Then set both
    bodies' `**Status:**` line to `Done`.
  - To cancel an item, close it as "not planned" and set its `**Status:**`
    to `Cancelled`. A plan or epic that is out of date rather than
    cancelled gets `Out of Date` and the `out-of-date` label instead.
- **Decisions:** `docs/DECISIONS.md` is the log of resolved architectural
  decisions. Don't re-litigate one in a new ticket or plan without a good
  reason, and append a new entry when your work resolves something.

## Workflow

| Stage          | What you produce                                                                                  | Required?                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1. Design      | The problem, goal, scope and decisions for an idea, before any epic, as a `design` issue          | Optional — for ideas that need working out before an epic                            |
| 2. Epic        | Goal, scope, story breakdown, and decisions for a large body of work, as an `epic` issue          | Optional — only for work spanning several stories                                    |
| 3. Ticket      | One unit of work (Story, Task, Bug, Spike) with testable acceptance criteria, as a `ticket` issue | **Yes** for code changes — small fixes can skip it (see below)                       |
| 4. Plan        | The implementation approach: steps, files, gotchas, tests, as a `plan` sub-issue. No code         | Optional — skip it when the criteria are clear and there's no real approach decision |
| 5. Implement   | The code, on a branch, as a PR against `main`; ticket and plan move to In Progress                | **Yes**                                                                              |
| 6. Review gate | The four-perspective review below, with every finding resolved or explicitly accepted             | **Yes** — a ticket isn't done until its criteria pass **and** this gate passes       |

**When you can skip the ticket.** A small, self-contained fix can go
straight to a PR if it changes no behaviour of the published packages:
CI and workflow fixes, tooling and scripts, docs, typos, and dependency
bumps that need no code changes. The PR description then does the
ticket's job: what was wrong, why this fixes it, and how you checked.
The PR still needs review. Anything that touches `packages/*/src`, the
`Walkthrough` schema, or fixtures needs a ticket, and so does anything
you'd want to discuss before doing. When in doubt, write the ticket.

Good acceptance criteria are observable. For anything in the analysis
pipeline, phrase them against the `Walkthrough` output ("the
`shared-helper` fixture's second story contains a `shared-ref` to
`calculateTotal`") rather than against implementation details.

### The review gate

Every PR is reviewed from four perspectives. One reviewer can cover all
four, or a team can split them, but each needs an explicit pass:

1. **Acceptance criteria.** Go through every criterion: met or not met, and
   where (file and test). Check that each criterion is tested against a
   fixture that actually exercises the behaviour, and that edge cases in
   the ticket notes have tests.
2. **Adversarial.** Assume it's wrong until shown otherwise: logic errors,
   unhandled edge cases, incorrect narrowing on the `Edge`/`StoryStep`
   discriminated unions, unsafe casts, error handling, and behaviour on a
   large real repository, not just the fixtures.
3. **Architecture and conventions.** The VCS boundary, a thin CLI,
   `SCHEMA_VERSION` bumps for breaking type changes, the
   `exactOptionalPropertyTypes` pattern, one concept per file, and no
   contradiction of `docs/DECISIONS.md` (see the conventions below).
4. **Determinism.** Anything that could make the same input produce
   different output: `Map`/`Set` iteration order reaching the output
   without an explicit, documented sort; `Date.now()`, `Math.random()` or
   other wall-clock data in the pipeline or the Walkthrough;
   locale-dependent comparisons (`localeCompare`); filesystem read order
   (`readdir` without a sort); fuzzy matching that could resolve
   differently across runs; and run-dependent state (the user's checkout,
   environment or git config) leaking into the output.

Then test by hand: run `diffthread analyze --base <ref> --json` against
the fixture or a real repo and check the behaviour the ticket targets.
Once the gate passes, open the PR with `Closes #{ticket} · Closes #{plan}`
as the first line of its description, and set the ticket's status to
`In Review`. Merging the PR closes both.

### Using an AI assistant (optional)

You don't need any AI tooling to contribute. The workflow above is the
process, and every artefact is a plain Markdown issue.

If you use [Claude Code](https://claude.com/claude-code), the repo enables
the optional [dev-workflow](https://github.com/arvanter/dev-workflow)
plugin, whose commands automate each stage: `/wf:design`, `/wf:architect` (epic),
`/wf:ticket`, `/wf:plan`, `/wf:implement`, `/wf:review` (which runs the
four review perspectives as parallel reviewers) and `/wf:next`.
`CLAUDE.md` and `.claude/workflow.md` hold the project guidelines those
tools read. They produce the same
artefacts and are held to the same review gate. Whatever tool wrote the
code, the PR author is responsible for it. The commands need plugin
version 0.10.0 or later (an older one looks for planning files in `.ai/`
and finds none) and the [`gh` CLI](https://cli.github.com) logged in with
the `project` scope (`gh auth refresh -s project`).

## Coding conventions

- **TypeScript strict** everywhere, plus `noUncheckedIndexedAccess` and
  `exactOptionalPropertyTypes` (see `tsconfig.base.json`). No `any`.
- **One file per pipeline stage** in `packages/core/src/pipeline/`, **one
  file per data-model concept** in `packages/core/src/types/`. Don't add
  a second concept to an existing file — add a new file and export it
  from the directory's `index.ts`.
- **ESM, `NodeNext` resolution** — relative imports need an explicit
  `.js` extension even though the source is `.ts`.
- **The VCS boundary is real, not just a convention** — `core` reaches
  version control only through the `VcsAdapter` type it defines, and the
  CLI passes in `@diffthread/vcs-git`. No file under `packages/core/src/`
  imports `@diffthread/vcs-git`, and nothing past `parse-diff.ts`
  references git-specific concepts. Git-specific work belongs in
  `vcs-git` itself. (The inversion lands with DT-001, along with an ESLint
  rule enforcing it.)
- **Optional fields under `exactOptionalPropertyTypes`** — never assign
  `undefined` to an optional property directly; spread the key in only
  when the value is defined (see the pattern in
  `packages/core/src/pipeline/resolve-revisions.ts`).
- **Walkthrough JSON is a versioned contract** — a breaking change to any
  type under `packages/core/src/types/` requires bumping
  `SCHEMA_VERSION` in `schema-version.ts` in the same change, and updating
  `docs/data-model.html`.

## Testing

- Vitest. `pnpm test` runs everything (run `pnpm build` first).
- New fixtures go in `fixtures/<scenario-name>/` as plain `base/`/`head/`
  source folders — see `fixtures/README.md` for the format and the
  existing scenario list before adding a new one (check it isn't already
  covered).
- Tests assert on the resulting `Walkthrough` JSON — snapshot plus
  targeted assertions on story order, not implementation details of a
  pipeline stage.
- CI runs on ubuntu and windows, and both must pass. Paths and line
  endings are where they usually differ.

## Releases

This repo uses [Changesets](https://github.com/changesets/changesets). If
your change affects published behaviour of `@diffthread/core`,
`@diffthread/vcs-git`, or `diffthread` (the CLI), run:

```bash
pnpm changeset
```

and describe the change. CI opens/updates a "Version Packages" PR from
accumulated changesets; merging that PR publishes to npm. Internal-only
changes (docs, CI, fixtures, `.claude` tooling) don't need a
changeset.

## Branching

Open a PR against `main` for every change — no direct pushes. Use
[Conventional Commits](https://www.conventionalcommits.org/) style for
commit messages: `type(scope): description`, where `scope` is the ticket
ID in lowercase when the change maps to one (e.g. `dt-012`), or a short
area name otherwise (e.g. `ci`, `deps`).
