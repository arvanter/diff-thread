# Contributing to DiffThread

## Principles first

Read the principles in `README.md` before proposing a change, especially
**deterministic** and **honest about gaps**. A PR that makes the pipeline
depend on an LLM call, or that silently guesses at an unresolvable edge
instead of recording it as unresolved, will be rejected regardless of how
well it otherwise works.

## Getting set up

From a fresh machine to a passing set of checks, in order. None of it
needs an AI tool.

### 1. Install the requirements

| Tool    | Version               | Check            |
| ------- | --------------------- | ---------------- |
| Node.js | 20.19+, 22.13+ or 24+ | `node --version` |
| pnpm    | 9                     | `pnpm --version` |
| git     | 2.33 or later         | `git --version`  |

- **Node.js:** install a supported version from
  [nodejs.org](https://nodejs.org/en/download), or with your Node version
  manager. `package.json` allows 22.12, but a dev dependency needs 22.13 or
  later, so pnpm warns on 22.12. CI runs on Node 20: if a check passes for
  you but fails in CI, try Node 20.
- **pnpm:** run `corepack enable`. Corepack ships with Node 20, 22 and 24,
  and makes `pnpm` the exact version `package.json` pins
  (`packageManager`). Node 25 and later don't ship Corepack: run
  `npm install -g pnpm@9.0.0` instead. With Node's official installers, both
  commands write into Node's install folder, so they may need `sudo`
  (macOS, Linux) or an administrator terminal (Windows). The first `pnpm`
  command may ask to download pnpm: answer yes.
- **git:** from [git-scm.com](https://git-scm.com/downloads) (Git for
  Windows on Windows). The tests don't need a git identity, but your
  commits do: set `user.name` and `user.email` before you commit.
- **A GitHub account,** to open an issue or a pull request. Without write
  access, fork the repo and push your branch to your fork.

Open a new terminal after installing anything, so it finds the new tools.

### 2. Clone the repo

```bash
git clone https://github.com/arvanter/diff-thread.git
cd diff-thread
```

With an SSH key, clone `git@github.com:arvanter/diff-thread.git`
instead. Without write access, fork the repo on GitHub first and clone your
fork.

If your clone is from before the repo moved here, clone again instead of
changing its address: its history is different, so never push its branches
here.

### 3. Install dependencies

```bash
pnpm install --frozen-lockfile
```

This installs exactly the versions `pnpm-lock.yaml` pins, as CI does, and
stops with an error instead of changing the lockfile if it is out of date.
No environment variables or secrets are needed.

### 4. Build

```bash
pnpm build
```

The packages resolve each other's types through `dist/`, so typecheck,
lint and test all need a build first. Build again after pulling changes.

### 5. Run the checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm format:check
```

CI runs the first three, after a build, on ubuntu and windows (on a pull
request, only [the tests it can affect](#testing)); run `format:check`
yourself, as CI doesn't. When all four pass, you're set up.

The browser test is separate, because it needs a browser download. Once
per machine, install Playwright's Chromium, then run it after a build:

```bash
pnpm --filter diffthread exec playwright install chromium
pnpm test:e2e
```

It runs on Linux and macOS only: on Windows it can't start `pnpm` and
`npm` as it does, or stop the CLI with Ctrl-C, so skip it there. CI runs
it on ubuntu.

### 6. Pick up work

The [Project board](https://github.com/orgs/arvanter/projects/1)
shows what's open. [How work is tracked](#how-work-is-tracked) says how to
take something on, with and without write access, [Workflow](#workflow) what
the review gate checks, and [Branching](#branching) how to name the branch
and write the commits.

## How work is tracked

**Without write access** you need none of the bookkeeping below. To report a
bug or suggest something, open a plain issue, with no ID, label or template.
To work on something, say so on its issue. When the change needs a ticket
([Workflow](#workflow) says which do), wait until a maintainer has made it:
they also keep its labels, its status and its place on the board. Only the
rules on decisions, at the end of this section, are for you too.

All planning lives in [GitHub Issues](https://github.com/arvanter/diff-thread/issues),
on the [DiffThread Project board](https://github.com/orgs/arvanter/projects/1).
Each issue body is a plain Markdown document with header fields
(`**Status:**`, `**Type:**`, `**Priority:**`, `**Epic:**`) at the top:

| Artefact | Issue title              | Labels                                    | Lives under                |
| -------- | ------------------------ | ----------------------------------------- | -------------------------- |
| Design   | `[DS-NNN] Design: Title` | `design`                                  | —                          |
| Epic     | `[EP-NNN] Epic: Title`   | `epic`                                    | —                          |
| Ticket   | `[DT-NNN] Title`         | `ticket`, `type:{type}`, `priority:{pri}` | its epic, as a sub-issue   |
| Plan     | `[DT-NNN] Plan: Title`   | `plan`                                    | its ticket, as a sub-issue |

- **Layout:** follow a recent issue of the same kind: a
  [design](https://github.com/arvanter/diff-thread/issues/103), an
  [epic](https://github.com/arvanter/diff-thread/issues/114), a
  [ticket](https://github.com/arvanter/diff-thread/issues/115) or a
  [plan](https://github.com/arvanter/diff-thread/issues/222). A ticket has
  the header fields, the problem, testable acceptance criteria, what is out
  of scope, notes and a change log.
- **Creating an issue:** add the labels from the table above, add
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
- **Changing a status:** edit the `**Status:**` line (and the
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
- **Decisions:** each resolved architectural decision is one record in
  `docs/decisions/`, and `docs/DECISIONS.md` is their index. Don't
  re-litigate one in a new ticket or plan without a good reason. When your
  work resolves something, add a new record and its line in the index, as
  the index says. Never edit an accepted record except its status list, a
  link's path when the record it points to is archived, a private name
  removed or a detail made generic for privacy, and an issue number or link
  that a repository move changed; the meaning stays the same. Any other change is a new record
  that names the part it supersedes.

## Workflow

| Stage          | What you produce                                                                                           | Required?                                                                            |
| -------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| 1. Design      | The problem, goal, scope and decisions for an idea, before any epic, as a `design` issue                   | Optional — for ideas that need working out before an epic                            |
| 2. Epic        | Goal, scope, story breakdown, and decisions for a large body of work, as an `epic` issue                   | Optional — only for work spanning several stories                                    |
| 3. Ticket      | One unit of work (Feature, Story, Task, Bug, Spike) with testable acceptance criteria, as a `ticket` issue | **Yes** for code changes — small fixes can skip it (see below)                       |
| 4. Plan        | The implementation approach: steps, files, gotchas, tests, as a `plan` sub-issue. No code                  | Optional — skip it when the criteria are clear and there's no real approach decision |
| 5. Implement   | The code, on a branch, as a PR against `main`; ticket and plan move to In Progress                         | **Yes**                                                                              |
| 6. Review gate | The four-perspective review below, with every finding resolved or explicitly accepted                      | **Yes** — a ticket isn't done until its criteria pass **and** this gate passes       |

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
four, or a team can split them, but each needs an explicit pass.
[`docs/REVIEWING.md`](docs/REVIEWING.md) lists the failures to look for, how
severe each kind is and what to try by hand.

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
   contradiction of a decision record (indexed in `docs/DECISIONS.md`; see
   the conventions below).
4. **Determinism.** Anything that could make the same input produce
   different output: `Map`/`Set` iteration order reaching the output
   without an explicit, documented sort; `Date.now()`, `Math.random()` or
   other wall-clock data in the pipeline or the Walkthrough;
   locale-dependent comparisons (`localeCompare`); filesystem read order
   (`readdir` without a sort); fuzzy matching that could resolve
   differently across runs; and run-dependent state (the user's checkout,
   environment or git config) leaking into the output.

Then test by hand, as
[Trying it by hand](docs/REVIEWING.md#trying-it-by-hand) says.
Once the gate passes, open the PR with `Closes #{ticket} · Closes #{plan}`
as the first line of its description, and set the ticket's status to
`In Review`. Without write access, leave the status to a maintainer. Merging
the PR closes both.

### Using an AI assistant (optional)

You don't need any AI tooling to contribute. The workflow above is the
process, and every artefact is a plain Markdown issue. If you use one,
`CLAUDE.md` holds the project guidelines for it, and its work is held to the
same review gate. Whatever tool wrote the code, the PR author is responsible
for it.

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

- Vitest. `pnpm test` runs everything (run `pnpm build` first). Page
  components (`*.test.tsx`) run in jsdom.
- The Playwright tests, `pnpm test:e2e`, pack and install the CLI, open its
  page in Chromium and run axe accessibility checks, on Linux and macOS
  only (run `pnpm build` first; see [Run the checks](#5-run-the-checks) for
  the one-time browser install).
- New fixtures go in `fixtures/<scenario-name>/` as plain `base/`/`head/`
  source folders — see `fixtures/README.md` for the format and the
  existing scenario list before adding a new one (check it isn't already
  covered).
- Tests assert on the resulting `Walkthrough` JSON — snapshot plus
  targeted assertions on story order, not implementation details of a
  pipeline stage.
- CI runs on ubuntu and windows, and both must pass. Paths and line
  endings are where they usually differ.
- CI splits the tests into shards, and `vitest.shards.ts` lists the slow test
  files, so that every shard takes about as long. Add a file that takes over
  10 seconds on Windows, and update the list when you rename one.
- On a pull request into `main`, CI runs only the tests of the packages that the change
  can affect. When a package starts to use another one, or a doc, a test tells
  you which rule in `vitest.affected.ts` to change.

## Releases

This repo uses [Changesets](https://github.com/changesets/changesets). If
your change affects published behaviour of `@diffthread/core`,
`@diffthread/vcs-git`, or `diffthread` (the CLI), run:

```bash
pnpm changeset
```

and describe the change. Internal-only changes (docs, CI, fixtures,
`.claude` tooling) don't need a changeset.

A maintainer makes a release in two steps:

1. Run `pnpm changeset version` on a branch, which turns the changesets into
   new versions and changelogs, and merge that as a PR.
2. Start the Release workflow on `main`. It publishes every version that is
   not on npm yet.

npm trusts that workflow per package, on the page of the package, so the first
version of a new one is published by hand. From an up-to-date `main` with no
changes, signed in to npm:

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm -r publish --access public
```

Use `pnpm`: `npm publish` leaves `workspace:*` in the package, which then
can't be installed. Start the Release workflow after it, which adds the tags.

The workflow can publish a package only after npm trusts it, which is set once
per package. Do it right before the workflow first publishes a new version of
the package, once the version PR is merged: npm drops the setting when nothing
is published with it within two days
([npm's guide](https://docs.npmjs.com/trusted-publishers)). On
`https://www.npmjs.com/package/<name>/access`, add a trusted publisher for
GitHub Actions with these values:

- **Organization or user:** `arvanter`
- **Repository:** `diff-thread`
- **Workflow filename:** `release.yml`
- **Environment name:** `npm`
- **Allowed actions:** turn on `npm publish`, which the workflow uses and which
  npm leaves off otherwise

npm doesn't check the values when you save them, so a typo shows only when the
workflow fails.

## Branching

Open a PR against `main` for every change. GitHub refuses a direct push, a
force-push and a deletion of `main`, and blocks a merge until these checks
pass: `lint` and `typecheck` on both systems, every shard of `test`, and
`browser`. No approval is required, and the branch may be behind `main`. An
admin can override the checks on a PR. On a PR from outside the project, every
CI run waits until a maintainer has looked at the change and lets it run.

The rule knows the checks by the names of the jobs in
`.github/workflows/ci.yml`. When you rename, split, add or remove a job or a
shard, ask an admin to update the "Protect main" ruleset at the same time: a
required name that no longer reports blocks every PR.

Name the branch `{type}/{id}-{slug}` in lower case, such as
`feat/dt-012-story-ordering`. The type comes from the ticket: `feat` for a
Story or Feature, `fix` for a Bug, `chore` for a Task, `spike` for a Spike.
A split plan has a branch of its own, with the plan's ID
(`feat/dt-001b-git-adapter`). Without a ticket, leave the ID out.

Use
[Conventional Commits](https://www.conventionalcommits.org/) style for
commit messages: `type(scope): description`, where `scope` is the ticket
ID in lowercase when the change maps to one (e.g. `dt-012`), or a short
area name otherwise (e.g. `ci`, `deps`). Imperative mood, lower case, no
trailing period, and one line only: no body and no tool attribution.

Open the PR when it is ready for review, never as a draft. Every push to it
runs all of CI, so send later changes in one push.
