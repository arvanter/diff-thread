# Workflow config — DiffThread

The dev-workflow commands read this file before doing anything else. Keep
the section headings as they are: the commands refer to them by name. Delete
the body of an optional section, or write "None", when it doesn't apply.

**Config version:** 10

Bump this only when you add the sections a newer plugin version expects
(see **Config versions** in the plugin README). The commands warn when it is
behind.

## Project

- **Description:** DiffThread — a deterministic CLI with a local web page (`diffthread view`, being built in M2), later an MCP server, that turns a TypeScript PR diff into an ordered Walkthrough of stories for a human reviewer, using static analysis only (ts-morph), never an LLM.
- **Ticket ID:** `DT-NNN` (zero-padded to 3 digits; split plans add a lower-case letter, e.g. `DT-001a`)
- **Epic ID:** `EP-NNN`
- **Design ID:** `DS-NNN` — fixed: the transition script recognises designs by this prefix, so the Ticket ID prefix must not be `DS`
- **Base branch:** `main` — every ticket branch starts from it and merges back into it
- **Ticket branches:** `{type}/{id}-{slug}` — type from the ticket: Story/Feature → `feat`, Bug → `fix`, Task → `chore`, Spike → `spike`; ID and slug in lower case (e.g. `feat/dt-012-story-ordering`); a split plan gets its own branch named with the plan's ID (e.g. `feat/dt-001b-vcs-git-adapter`)
- **Delivery:** push the ticket branch and open a PR into `main`; never push to `main` directly. Open the PR only when it is ready for review, never as a draft, and send later changes to it in one push (`CLAUDE.md`, "Branch strategy"). CI (ubuntu + windows) must pass on the PR.
- **Repositories:** This folder
- **Commits:** Conventional Commits, `type(scope): description` — scope is the ticket ID in lower case (e.g. `dt-012`), otherwise a short area name (e.g. `ci`, `deps`); imperative mood, lower case, no trailing period — always a single line, with no body and no `Co-Authored-By` or other tool attribution
- **Extra ticket types:** None
- **Scratch folder:** `.ai/scratch/` (the only thing left in `.ai/`, which is gitignored; excluded from lint) — check baselines and results, the approved copies of tests, pulled issue bodies, review snapshots, manual test steps, notes, throwaway probes; name files after the ticket (e.g. `DT-001a-manual-test.md`)

## Tracker

Where designs, epics, tickets and plans live: GitHub issues on a Project board. Every command reads and writes them there, and stops if `gh` can't reach them (see **Trackers** in the plugin README for the setup).

- **Tracker:** `github`
- **Repo:** `arvanter/diff-thread`
- **Project:** `arvanter/1`
- **Status field:** `Status`, with options Pending → `Todo`, In Progress → `In Progress`, Done → `Done`

## Key directories

- `packages/vcs-git/` — git adapter: worktree checkout, raw diff text. The only package that knows git exists.
- `packages/core/` — data model (`src/types/`, one file per concept) and analysis pipeline (`src/pipeline/`, one file per stage, plus stage-private helper files that the pipeline barrel does not export). No CLI or UI code.
- `packages/cli/` — npm package `diffthread`: composition root (injects vcs-git into core), commander parsing, Walkthrough formatting and `diffthread view` (its local server, opening the browser); no analysis logic
- `packages/web/` — the page `diffthread view` serves (Vite + React); private, built to static files that the CLI's build copies into `packages/cli/dist/page/`
- `fixtures/` — plain `base/`/`head/` TS source pairs, one per pipeline scenario, each with its `walkthrough.json`/`.txt` end-to-end snapshots (see `fixtures/README.md`)
- `packages/core/test/helpers/build-fixture-repo.ts` — builds real git history from a fixture at test time
- `docs/` — `ARCHITECTURE.md`, `DECISIONS.md` (the index of the decision records), `ROADMAP.md`, `data-model.html`
- `docs/decisions/` — the decision records, one MADR record per decision (`NNNN-slug.md`), with `archive/` for records whose every part is superseded

## Context docs

Which docs each command loads. `CLAUDE.md` is always in context, so don't list it.

`design` is the brainstorm that comes before an epic: it loads the docs that frame what to build and why.

| Doc                                         | Load in                                            | When                                                                                                                                                                                                                                    |
| ------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/ARCHITECTURE.md`                      | design, architect, ticket, plan, implement, review | Always — package boundaries, pipeline stage order, VCS boundary, data model                                                                                                                                                             |
| `docs/DECISIONS.md`                         | design, architect, ticket, plan, implement, review | Always — the index of the decision records, one line per active record; never re-litigate a resolved decision                                                                                                                           |
| A record in `docs/decisions/`               | design, architect, ticket, plan, implement, review | When the work touches it: its index line or a citation names what the work changes. Read it before changing what it governs                                                                                                             |
| `docs/decisions/archive/`                   | design, architect, ticket, plan, implement, review | Only when the work is about a decision's history                                                                                                                                                                                        |
| `docs/ROADMAP.md`                           | design, architect, ticket, plan                    | Always — an epic maps onto one milestone (M1–M4), a ticket outside the current milestones (M1, and M2 since its epic EP-002 started) is scope creep, and a plan touching an open design question must resolve it or explicitly defer it |
| `docs/ROADMAP.md`                           | review                                             | Only if the ticket touches an open design question (cycle handling, shared-symbol ownership, dual type-checking performance, signature-change blast radius)                                                                             |
| The pipeline stage file(s) the work touches | plan, implement                                    | Always — each stage file's doc comment states its contract                                                                                                                                                                              |
| `fixtures/README.md`                        | plan, implement, review                            | When the work adds or changes a fixture                                                                                                                                                                                                 |
| `docs/designs/design-system.md`             | plan, implement, review                            | When the work changes how the page looks: a value, a component or a state                                                                                                                                                               |

## Design and architecture

Optional settings for `/design` and `/architect`. A line set to "None" means the command's default. Names and paths only: never put a password, key, token or secret here.

- **Design system:** `docs/designs/design-system.md`
- **Docs folder:** `docs/designs/`
- **UI designs folder:** None
- **UI design tool:** None
- **Extra instructions:** None

## Checks

Run in `/implement` (once on a new ticket branch as the baseline, after significant changes, and at the end) and in `/review` (once before reviewers, unless `/implement`'s final run still matches the code, and once after triage fixes). Build runs before lint because the type-aware lint rules need the built packages.

| Check     | Command          | Runs |
| --------- | ---------------- | ---- |
| build     | `pnpm build`     | Auto |
| typecheck | `pnpm typecheck` | Auto |
| lint      | `pnpm lint`      | Auto |
| test      | `pnpm test`      | Auto |
| e2e       | `pnpm test:e2e`  | Auto |

Always run at the workspace root; no scoping by area (`pnpm -r` is cheap at this repo's size). For a single package while iterating: `pnpm --filter @diffthread/core test`. `e2e` is the Playwright browser test: it packs and installs the CLI from the build, so it runs after `build`, and it needs Playwright's Chromium once per machine (`pnpm --filter diffthread exec playwright install chromium`). It runs on Linux and macOS only: on Windows it can't start `pnpm` and `npm` as it does, or stop the CLI with SIGINT, so record it as skipped there.

## Tests

What `scripts/ac-coverage.sh` and `scripts/test-contract.sh` use to check a ticket's **Test map** and its approved tests.

- **Test files:** `packages/*/test/**/*.test.ts`, `packages/*/test/**/*.test.tsx`, `packages/*/test/**/*.e2e.ts`
- **Run one test:** `pnpm exec vitest run {file} -t "{name}"`; for a `.e2e.ts` file, `pnpm test:e2e -g "{name}"` after `pnpm build`
- **Test name finders:** None
- **Assertion calls:** None

## Working preferences

How `/implement` works through a ticket. `/review` follows **Test review stops** too, for a test it writes to prove a fix. What the user says for one ticket wins over this.

- **Test review stops:** `off` — each failing test is still written and locked first, then listed at the end for review
- **Checkpoint commits:** `off` — everything stays uncommitted until `/review` ships it

## Non-negotiables

Rules that stop the workflow. If a design, epic, ticket or plan would break one, stop and flag it to the user explicitly. Never work around it quietly.

- **Deterministic.** No LLM anywhere in the analysis pipeline, and no other source of non-determinism: same input, same output, byte for byte. No `Date`, `Date.now()`, `Math.random()` or `localeCompare` in `packages/core/src/pipeline/`; no output order that depends on `Map`/`Set` iteration, AST traversal or filesystem read order without an explicit, documented sort and tie-break.
- **No run-dependent data in the Walkthrough.** No wall-clock or per-run fields anywhere in it, `metadata` included; timings and warnings such as a dirty checkout go to stderr via `onDiagnostic`.
- **VCS boundary.** Nothing under `packages/core/src/pipeline/` past `parse-diff.ts` imports from `@diffthread/vcs-git` or references git-specific concepts. Only `packages/vcs-git/` knows git exists.
- **Honest about gaps.** A call or reference that can't be resolved statically becomes an `Edge` with `resolved: false` and a `reason` — never guessed, never silently dropped; it always surfaces in `Walkthrough.unresolvedEdges`. Two scoped exceptions: gaps inside unchanged context code are not listed (DECISIONS.md, "Gaps in unchanged context are not reported"), nor are uses of plain data fields, lookups and `any` values (DECISIONS.md, "Uses of properties, accessors and enums").
- **Read-only tool.** DiffThread never modifies the repository or change it reviews; it writes only to temp directories.
- **Walkthrough JSON is a versioned contract.** A breaking change to any type under `packages/core/src/types/` reachable from `Walkthrough` bumps `SCHEMA_VERSION` (`packages/core/src/types/schema-version.ts`) in the same change.

## Conventions

The checklist used by the `/plan` and `/implement` convention pre-checks, the epic and plan critics, and the architecture reviewer. Phrase each as "if the change does X → check Y".

- **Util:** if the change adds or touches `packages/core/src/util/` → the helper is pure and dependency-free (no ts-morph, no core types) and used by more than one stage; one file per helper, barrel `index.ts`, not re-exported from the package root.
- **Pipeline:** if the change touches `packages/core/src/pipeline/` → name the stage(s); confirm one file per stage (a stage's private helper files sit next to it and stay out of the pipeline barrel; a helper shared by several stages that can't go in `util/` does the same, and ARCHITECTURE.md names the stages sharing it) and that nothing past `parse-diff.ts` needs git (that logic belongs in `resolve-revisions.ts`, `parse-diff.ts` or `vcs-git`).
- **Ordering:** if the change sorts, groups or deduplicates → the comparator and tie-break are explicit; `sort()` always has a comparator; no reliance on `Map`/`Set` iteration order.
- **Types / schema:** if the change adds or changes a type in `packages/core/src/types/` → state whether it is breaking and bump `SCHEMA_VERSION` if so (runtime-only types such as `VcsAdapter` and `ResolvedRevisions` are exempt); note which other types reference it; one file per concept, with a barrel `index.ts`.
- **Data-model diagram:** if the change touches a type in `packages/core/src/types/` (fields, unions, runtime-only types) → `docs/data-model.html` changes in the same diff, unless the change is invisible in the diagram (doc comments only).
- **Named constants:** if the change adds or touches code that compares or produces values from a fixed set (reasons, kinds, roles, lookup-key prefixes) → the set is one `as const` object with a type derived from it, and the code uses the constant, never a retyped string; no TypeScript `enum`. Touched code that still uses raw strings for such a set is converted in the same change.
- **Optional fields:** if the change adds an optional property → under `exactOptionalPropertyTypes`, spread the key in only when defined, never assign `undefined` (pattern: `resolveRevisions` in `packages/core/src/pipeline/resolve-revisions.ts`).
- **CLI thinness:** if the change touches `packages/cli/` → argument parsing, Walkthrough formatting and `diffthread view` (its local server, opening the browser) only; any analysis logic belongs in `core`.
- **Fixtures:** if the change adds a fixture → plain `base/`/`head/` folder pair with no committed `.git` (fake installed packages in an `installed/` overlay, never a committed `node_modules`), documented in `fixtures/README.md`, not duplicating an existing scenario, with its `walkthrough.json`/`.txt` snapshots and an entry in `packages/cli/test/fixture-walkthroughs.test.ts`.
- **Discriminated unions:** if the change handles `Edge` or `StoryStep` → narrow on the discriminant exhaustively; no unsafe casts.
- **TypeScript:** strict, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, no `any`; ESM + `NodeNext` with explicit `.js` extensions on relative imports; explicit return types.
- **Lint limits:** functions ≤ 60 lines, complexity ≤ 10, nesting ≤ 3, ≤ 3 parameters (tests exempt); a rule wrong for one line is disabled on that line with a reason, never loosened in `eslint.config.js`.
- **Comments:** none by default. Allowed: short doc comments on exported API that tell a consumer what types can't (the Walkthrough JSON contract, the `VcsAdapter` contract, an option's default) and the reason on an `eslint-disable`. Not allowed: narration, restating code, history, ticket references, TODOs, internal reasoning.
- **Page and local server:** if the change touches `packages/web/src/` or the `view` server → reviewed code is shown only as text (lint bans raw HTML); core is imported only as `@diffthread/core/types` (lint); nothing is loaded from outside the local server and nothing is inline (the content security policy, `built-page.test.ts`); every request is checked for `Host`, `Origin` and key before its path or method; a newly bundled package has a license we can ship under MIT and is listed in `THIRD-PARTY-NOTICES.md`.
- **Places and lines:** if the change adds a file outside `packages/web/src/map/boxes/` that works out groups, places or lines → it is in the lint block for them in `eslint.config.js` (no clock, no chance, no sort without a comparator, and of `Math` only what every browser rounds the same).
- **Published behaviour:** if the change affects a published package's behaviour → add a changeset (`pnpm changeset`).
- **Decisions log:** if the change touches `docs/DECISIONS.md` or `docs/decisions/**` → it follows [0083 Decisions: one MADR record each, with an index and an archive](../docs/decisions/0083-decisions-one-madr-record-each-with-an-index-and-an-archive.md): a new decision is a new record, named with the next free number (archived records count, and it must still be free on `main` when the PR merges) and the slug rule, with an index line in its group; when it supersedes part of an older record, the older record gets a `Partly superseded by` line and the new one a matching `Supersedes part of` line, each with a link and the same short description, and the older record's index line names the changed part and states only what still holds; an accepted record is never edited except its status list, a link's path when the record it points to moves to the archive, a private name removed for privacy, and an issue number or link that a repository move changed, and the meaning stays the same ([0085 The repo moved to `arvanter/diff-thread` with a rewritten history](../docs/decisions/0085-the-repo-moved-to-arvanter-diff-thread-with-a-rewritten-history.md)); a record is archived only when every part of it is superseded, with every link to it updated and its line moved from the index to the archive list.
- **Private repos:** if the change, its issue, its PR or its commit message mentions a private repo the tool is measured on → it is called "repo A", "repo B" and so on, never named, and nothing else in the text identifies it.
- **Milestone scope:** if the work reaches past the current milestones (M1, and M2's web UI epic EP-002) → flag it; solve the current milestone's problem, not a hypothetical future one.

## Failure modes

What the adversarial reviewer and the epic and plan critics should hunt for in this project, beyond generic logic errors.

- Output order that depends on `Map`/`Set` insertion order, AST traversal order or `readdir` order with no explicit tie-break — fine on the fixture, flips on a refactor or another OS.
- Floating or fuzzy heuristics (e.g. matching a hunk to a symbol by approximate position) that could resolve differently across runs of the same diff.
- An unresolvable reference (DI, callbacks, event emitters, dynamic property access) that is guessed at or silently dropped instead of surfacing as an unresolved `Edge`.
- Behaviour that only holds on the small fixtures: large real-world repos, renamed or deleted files, binary files, empty diffs, files outside the `tsconfig.json` project.
- Windows vs POSIX differences: path separators, CRLF line endings in diffs and fixtures, case-insensitive paths (CI runs both).
- Any write to, or state change in, the reviewed repo (it must stay read-only).
- Incorrect narrowing of the `Edge`/`StoryStep` discriminated unions.
- A "no real change" verdict (formatting-only, same signature) that compares each symbol's text on its own and misses what changes behaviour around it: symbol order, statement boundaries moved by a line break (ASI), comments outside the span, or printer output that depends on how the node was built.
- Line numbers taken from TypeScript's line map, which also breaks at a lone `\r`, U+2028 and U+2029, where git counts `\n` only.
- A tie-break on absolute file paths (temp worktree, the user's checkout, the lib folder): they differ per machine and OS; compare repo-relative paths, repo code before external.
- Work that runs over the whole program on every run (an `Array.includes` inside a loop over files, repeated directory listings), even when the diff can't need it: fine on fixtures, seconds on a large repo.
- A per-side owner that differs between base and head only because something around it changed, which splits one edit into a false `removed` + `added`.
- A separate rule for which symbols can be linked or searched, kept apart from the walk that actually makes the edges: the two drift, and callers go missing with nothing in the output to show it.
- A stage whose output keeps a promise (every change shown exactly once, every `via` symbol in `context.symbols`) only because its caller passes the right input, with no check: a future caller breaks it silently. Check the promise where it is made, and throw on a breach as a pipeline bug.
- A comparator with tie-break keys whose tests never need any key past the first: give each key a case where it alone decides the order.
- Text the reviewed code controls (names, paths, hints) printed to a terminal without escaping control characters.
- A type lookup tested only on a plain class: try it in strict mode on a receiver that may be undefined, a mapped type (`Readonly<T>`), an intersection, and a union of these.

## Extra agents

Project-specific agents in `.claude/agents/`, run alongside the shared ones.

| Agent               | In `/plan` when | In `/review` when | What to send                                                                                |
| ------------------- | --------------- | ----------------- | ------------------------------------------------------------------------------------------- |
| determinism-auditor | Never           | Always            | The same body as the shared reviewers (ticket, project rules, check results, code snapshot) |

## Severity rules

Optional overrides to the default severities in `/review`.

- Non-deterministic output is Critical.
- A Determinism Auditor finding is never Low: even a "theoretical" one is at least Medium unless the user explicitly judges it unreachable.
- A broken VCS boundary is at least High.

## Triage

What `/review` must ask about before fixing a finding, on top of its own list (see **What `/review` asks you** in the plugin README).

- **Risk paths:** `packages/core/src/types/**`, `packages/vcs-git/**` — the types are the Walkthrough JSON contract, and vcs-git is the only code that runs git on the reviewed repo (the read-only rule); both are Non-negotiables, so any change there is your call

## Manual testing

What to suggest in `/review` Phase 4b, by kind of change. The optional tool lines (base URL, log-in, auth) are also used by `/plan` and `/implement` when they check a manual step against the code, and by `/close` for its Postman reminder; this repo has no HTTP API: its only server is the one `diffthread view` starts on a random port with a new key each run, so it has none.

- **Pipeline stage changed** — run `diffthread analyze --base <ref> --json` against the relevant fixture (or a real repo if one is handy) and check the Walkthrough shows the behaviour the ticket targeted; run it twice and confirm the output is byte-identical.
- **Pipeline stage changed, before the CLI reaches it** — run the pipeline up to that stage on a real commit range of this repo with a scratch vitest probe (own config under `.ai/scratch/`, not `*.test.ts`), twice, and check the output is identical and its gaps are real.
- **CLI flag or output format changed** — run `diffthread analyze` with and without the flag and compare the output.
- **`view`, its server or the page changed** — after `pnpm build`, run `node packages/cli/dist/index.js view --base <ref>`: the terminal says what it is doing, then shows the address the browser opens; look at the page in light and dark; Ctrl-C returns to the prompt at once and `echo $?` prints 0. With it running, open the address with `localhost` in place of `127.0.0.1`, and then without the key: both are refused with 403. On Windows, at least the first check.
- **Type/schema change** — confirm `SCHEMA_VERSION` was bumped where appropriate and that `cli` still compiles against the new shape.
- **Fixture added** — run `buildFixtureRepo` against it manually and confirm its `base/`/`head/` produce the intended scenario.
- **VCS adapter changed** — exercise it against a real repo on the platform not covered by the session (Windows ↔ Linux) and confirm the reviewed repo is left untouched (`git status` clean, no stray worktrees).

## Close-out

Extra steps `/review` runs before it ships the PR, after triage fixes and manual testing.

- **Republish the data-model artifact** if `docs/data-model.html` differs from `main` (`git diff --quiet main -- docs/data-model.html` exits non-zero): publish that file with the Artifact tool to <https://claude.ai/artifact/8nPHidFFBXFRorHJL4SPmF> (read the artifact first if this session hasn't), never to a new URL. Include the link in the triage summary, or "Data model: unchanged". If the diff touched `packages/core/src/types/` but not `docs/data-model.html`, stop and update the HTML first unless the change is invisible in the diagram.

## Ranking

Default order (Critical → unblockers → High → clusters → Medium → Low), with High-priority work ordered by the milestone sequence in `docs/ROADMAP.md` (M1 before M2, M2 before M3 and M4), and within a milestone by its epic's Stories table.

## Status doc

None
