# Review Command

Run the mandatory review gate for a completed ticket. Collects a shared code snapshot once, spins up four parallel reviewers with that context pre-loaded, consolidates findings, then walks through each issue one-by-one with the user so every concern is triaged before the ticket closes.

## Trigger Conditions

**TRIGGER this command when the user:**

- Has just finished implementing a ticket and wants to review it
- Uses words like "review", "run the review gate", "let's review"
- Selects "Run the review gate" from a post-implementation prompt
- Explicitly invokes `/review`

**DO NOT TRIGGER when the user:**

- Is still implementing or planning
- Is asking a general code question not related to a specific ticket

---

## Workflow

### Phase 1: Load Context

Silently load the following before doing anything else:

1. The ticket file — find it in `.ai/tickets/in-progress/` using the provided ticket ID. If not found, check `done/` (reviews may run after a ticket has been pre-closed).
2. `docs/ARCHITECTURE.md` — package boundaries, pipeline stage order, data model
3. `docs/ROADMAP.md` — only if the ticket touches one of the open design questions (cycle handling, shared-symbol ownership, dual type-checking performance, signature-change blast radius)

Note: `CLAUDE.md` is already loaded via the system prompt — do not re-read it. Only read `docs/DECISIONS.md` if the ticket touches an area with a resolved decision (VCS boundary, release process, package naming).

If the ticket cannot be found, ask the user for the path before proceeding.

---

### Phase 1b: Pre-run Checks

Before launching any reviewer agents, run lint/typecheck/test once and capture the output. Agents will receive this output as context — they must not re-run these commands themselves.

1. Run at the workspace root (these cover all packages; no need to scope by touched package since `pnpm -r` is cheap at this repo's size):

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test
```

2. Capture stdout + stderr for each.

3. Format the result as a block to embed in every agent prompt:

   ```
   lint: PASS / FAIL
   typecheck: PASS / FAIL
   build: PASS / FAIL
   test: PASS (N tests) / FAIL
   --- output ---
   {paste raw output only if there were failures; omit if all green}
   ```

4. If any check fails, note it as `FAIL` and include the full error output. Do not abort the review.

---

### Phase 1c: Collect Code Snapshot

Read all modified files **once** here in the main agent — do not leave this to the reviewer agents. Agents will receive the snapshot as context and must not use Read or Bash tools to re-read files.

1. Run `git diff main...HEAD` (or `git diff HEAD~1` if not yet on a feature branch) to get the full diff. Capture the output.

2. For each file listed as modified in the ticket (under "File changes expected" or derived from the diff), read its **current full content** using the Read tool.

3. Also read any files explicitly listed in the ticket Notes that are directly relevant (e.g. a type file in `packages/core/src/types/` that a changed pipeline stage depends on).

4. Format everything into a **CODE SNAPSHOT** block structured as:

   ```
   === GIT DIFF ===
   {full git diff output}

   === CURRENT FILE CONTENTS ===

   --- {file path} ---
   {full file content}

   --- {file path} ---
   {full file content}

   {repeat for each modified file}
   ```

5. This snapshot replaces all file reading inside the reviewer agents. Agents work from what is provided — they do not call Read, Glob, Grep, or Bash.

6. If the snapshot is too large to embed in four prompts, write it once to `.ai/scratch/{TICKET_ID}-review-snapshot.md`, which is gitignored (see CLAUDE.md, "Working files"). Instead of the embedded block, tell each reviewer to read **only** that file. Never put it in a system temp directory.

---

### Phase 2: Run Four Parallel Reviewers

Launch all four reviewer agents **simultaneously** using the Agent tool. Do not wait for one to finish before starting the next. Embed `{ticket_content}`, `{check_output}`, and `{code_snapshot}` directly in each prompt.

#### Reviewer A — Acceptance Criteria Auditor

> You are a strict QA auditor reviewing a completed implementation. Your job is to go through every acceptance criterion in the ticket one by one and verify it is fully met. For each criterion: state MET or NOT MET, cite the specific file and line(s) from the snapshot that satisfy it, and note any gaps, partial implementations, or missing test coverage. Do not summarise — be exhaustive.
>
> Also check: are there any acceptance criteria that are tested only against a fixture that doesn't actually exercise the behaviour claimed? Are there edge cases mentioned in the ticket notes that have no test?
>
> **Do not read any files.** Everything you need is provided below.
>
> TICKET:
> {ticket_content}
>
> PRE-RUN CHECK RESULTS (do not re-run these commands):
> {check_output}
>
> CODE SNAPSHOT:
> {code_snapshot}

#### Reviewer B — Adversarial Engineer

> You are an adversarial code reviewer. Assume the implementation is wrong until proven otherwise. Read the code snapshot and actively look for: logic errors, unhandled edge cases, incorrect type narrowing on the `Edge`/`StoryStep` discriminated unions, type unsafety (no `any`, unsafe casts), incorrect error handling, and anything that could break in production — including on a large real-world repo, not just the fixtures.
>
> Be sceptical. Report every concern, however minor. For each issue state: what the problem is, where it is (file + line), and what the impact is if left unfixed.
>
> **Do not read any files.** Everything you need is provided below.
>
> TICKET:
> {ticket_content}
>
> PRE-RUN CHECK RESULTS (do not re-run these commands):
> {check_output}
>
> CODE SNAPSHOT:
> {code_snapshot}

#### Reviewer C — Architecture & Convention Guard

> You are an architecture reviewer. CLAUDE.md is already available in your context — do not re-read it. Only read `docs/DECISIONS.md` if the ticket touches the VCS boundary, release process, or package naming (this is the one file you may read if needed). Check the code snapshot for: violations of the VCS boundary (anything past `parse-diff.ts` in `packages/core/src/pipeline/` importing from `@diffthread/vcs-git` or referencing git-specific concepts), the CLI gaining analysis logic instead of staying a thin wrapper, a breaking change to a type in `packages/core/src/types/` without a `SCHEMA_VERSION` bump, optional fields assigned `undefined` directly instead of following the `exactOptionalPropertyTypes` spread pattern, a second concept folded into an existing file instead of getting its own file, a change to a type in `packages/core/src/types/` (fields, unions, or runtime-only types such as `VcsAdapter`) with no matching change to `docs/data-model.html` in the same diff, comments that break the CLAUDE.md "Comments" convention (narration, restating code, history, ticket references, TODOs, internal reasoning: anything that isn't a consumer-facing doc on exported API or an eslint-disable reason; flag each with file + line), and any resolved decision in `docs/DECISIONS.md` being contradicted.
>
> Report every violation with file + line and the specific rule it breaks.
>
> **Do not read any files other than `docs/DECISIONS.md` if required (see above).** Everything else is provided below.
>
> TICKET:
> {ticket_content}
>
> PRE-RUN CHECK RESULTS (do not re-run these commands):
> {check_output}
>
> CODE SNAPSHOT:
> {code_snapshot}

#### Reviewer D — Determinism Auditor

> You are auditing this change specifically for non-determinism, because DiffThread's first principle is that the same input must always produce the same output. Read the code snapshot and look for: iteration over a `Map` or `Set` whose order affects the output (array ordering, string concatenation order) without an explicit, documented sort/tie-break applied afterward; `Date.now()`, `Math.random()`, or wall-clock-dependent logic anywhere in `packages/core/src/pipeline/` or in anything else that feeds the Walkthrough. No field is exempt: the whole Walkthrough, `metadata` included, must be byte-identical across runs on the same input, and run-dependent data (timings, the dirty-checkout warning) belongs on stderr via `onDiagnostic`, never in the output. `metadata.startedAt`/`timings` are removed in DT-007; until then, flag any new code that reads or extends them; floating/fuzzy matching heuristics (e.g. matching a hunk to a symbol by approximate position) that could resolve differently across two runs of the same diff; and any reliance on filesystem read order (e.g. `readdir` without a sort) where it affects story or step ordering.
>
> For each finding, state exactly what varies between runs and under what condition (e.g. "if two changed symbols are declared in the same file with no explicit tie-break, their relative story order depends on `Map` insertion order, which here depends on AST traversal order — fine today, but undocumented, so a future refactor could silently flip output for identical input").
>
> **Do not read any files.** Everything you need is provided below.
>
> TICKET:
> {ticket_content}
>
> PRE-RUN CHECK RESULTS (do not re-run these commands):
> {check_output}
>
> CODE SNAPSHOT:
> {code_snapshot}

---

### Phase 3: Consolidate Findings

Once all four agents have returned:

1. Collect every finding from all four reviewers into a single flat list
2. Deduplicate — if multiple reviewers flagged the same issue, merge them into one entry and note that multiple reviewers raised it (this increases its priority)
3. Assign a severity to each issue:
   - **Critical** — would cause incorrect behaviour, non-deterministic output, or a security vulnerability in production
   - **High** — violates a project convention, the VCS boundary, or an acceptance criterion; must be addressed before closing
   - **Medium** — suboptimal but not blocking; can be addressed now or tracked as a follow-up ticket
   - **Low** — minor style or nitpick; acknowledge and move on
4. Sort: Critical first, then High, Medium, Low

A Determinism Auditor finding is never Low by default — non-determinism contradicts the project's first principle, so even a "theoretical" finding should be at least Medium unless the user explicitly judges it unreachable.

If there are **no findings**, skip directly to Phase 4b.

---

### Phase 4: Triage Issues with the User

Present a brief summary of what was found (e.g. "3 issues found: 1 Critical, 1 High, 1 Medium"), then work through each issue **one at a time** in severity order.

For each issue:

1. Show the finding clearly:
   - **Severity:** Critical / High / Medium / Low
   - **Reviewer(s):** which reviewer(s) flagged it
   - **Issue:** description of the problem
   - **Location:** file and line number if applicable
   - **Impact:** what breaks if left unfixed

2. Use `AskUserQuestion` to ask how to handle it. Always include relevant fix options based on the type of issue, plus a "Won't fix" path and an "Other" path (the tool adds Other automatically):

   For fixable code issues:
   - Fix it now — implement the fix before closing the ticket
   - Create a follow-up ticket — track it but don't block this ticket
   - Won't fix — acknowledge and move on (ask for a brief reason)

   For convention/architecture issues:
   - Fix it now
   - Update the convention instead — if the implementation is intentionally different, update `CLAUDE.md` and/or `docs/DECISIONS.md`
   - Create a follow-up ticket
   - Won't fix

   For acceptance criteria gaps:
   - Fix it now — implement the missing behaviour
   - Adjust the acceptance criteria — if the criterion is wrong, update the ticket
   - Won't fix

3. If the user chooses **Fix it now**: implement the fix immediately using the file contents already in context from Phase 1c. Move on to the next issue **without running build or tests**. Checks run once at the end of the full triage (Phase 5), not after each individual fix. Exception: if a fix is large or risky (e.g. a change to pipeline ordering logic, a new dependency, a `SCHEMA_VERSION` bump), run `pnpm build && pnpm typecheck && pnpm test` immediately for that fix before continuing.

4. If the user chooses **Create a follow-up ticket**: note the issue in a short summary to present at the end. Do not create the ticket now — just record it.

5. After the user responds, move immediately to the next issue without preamble.

---

### Phase 4b: Manual Testing

After all code fixes from Phase 4 are done (or immediately if there were no findings), use `AskUserQuestion` to ask the user to run any manual tests relevant to this ticket. Doing this after fixes ensures the test reflects the final state of the code.

Derive the suggestion from what was implemented:

- **Pipeline stage changed** — suggest running `diffthread analyze --base <ref> --json` against the relevant fixture (or a real repo, if the user has one handy) and eyeballing the resulting `Walkthrough` for the specific behaviour the ticket targeted
- **CLI flag or output format changed** — suggest running `diffthread analyze` with and without the flag and comparing output
- **Type/schema change** — suggest confirming `SCHEMA_VERSION` was bumped appropriately and that consumers (`cli`) still compile against the new shape
- **Fixture added** — suggest confirming the fixture's `base/`/`head/` actually produce the intended scenario by running `buildFixtureRepo` against it manually

If none of the above apply (e.g. a pure docs or CI change with no runtime surface), say so and skip the prompt.

Frame the ask clearly — describe exactly what to test and what a passing result looks like. If there are more than a couple of steps, or the user asks for them in a file, write them to `.ai/scratch/{TICKET_ID}-manual-test.md` (gitignored), with each step's command and its pass condition. Then use `AskUserQuestion` with the options:

- Tested — all looks good
- Tested — found an issue (describe it)
- Skip — will test separately

If the user reports an issue, treat it as a new Critical finding, implement the fix, then re-present the manual testing prompt once. If the user skips, note that manual testing was deferred in the final summary.

---

### Phase 5: Close the Ticket

After Phase 4b is complete (or skipped):

1. If any "Fix it now" changes were made, run `pnpm lint && pnpm typecheck && pnpm build && pnpm test` **once** to confirm everything is green. This is the single check pass for the entire triage — do not run it again per-fix unless a fix was individually large or risky (see Phase 4 step 3).
2. **Republish the data-model artifact** if `docs/data-model.html` differs from `main` (`git diff --quiet main -- docs/data-model.html` exits non-zero). Use the Artifact tool to publish that file to the URL recorded in CLAUDE.md ("Data model diagram"), reading the artifact first if this session hasn't. Do it here, after all fixes, so the published page matches the final code. Include the link in the triage summary. If the diff touched `packages/core/src/types/` but not `docs/data-model.html`, stop and update the HTML first, unless the change is truly invisible in the diagram (doc comments only).
3. Present a brief triage summary:
   - Fixed: list what was changed
   - Follow-ups: list any issues noted for follow-up tickets
   - Won't fix: list any acknowledged skips
   - Data model: the artifact link if it was republished, or "unchanged"
4. Run the transition script to close the ticket and plan in one step:

```bash
bash scripts/dt-transition.sh DT-XXX done
```

5. If all stories in the parent epic are now done, close the epic too:

```bash
bash scripts/dt-transition.sh EP-XXX done
```

6. Confirm the PR status with the user:

   - If a PR was already opened before the review started (the user chose "Open a PR, then run the review gate" in `/implement`), note that and ask if any fixes from this review need pushing:

     > "A PR is already open for this work. {N} fix(es) were made during review — push them now?"
     - Yes — push the fixes
     - No — I'll push manually

   - Otherwise, ask whether to open a PR now:

     > "Ready to open a PR against main?"
     - Yes — commit, push to a feature branch, and open the PR
     - No — I'll push manually later

7. If any follow-up issues were noted, ask the user if they want to create those tickets now using `/ticket`.

---

## User Input

Ticket ID to review: {USER_INPUT}
