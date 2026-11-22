# Implement Command

Implement changes from an existing plan file.

## Trigger Conditions

**TRIGGER this command when the user:**

- Asks to implement, build, or code a change
- Uses words like "implement", "build", "code this up", "make the changes", "let's do it"
- Selects "Implement now" from a plan confirmation prompt
- Explicitly invokes `/implement`
- Has an existing plan and wants to execute it

**DO NOT TRIGGER when the user:**

- Is still in the planning or design phase
- Is asking questions or reviewing code without requesting changes
- Has not yet confirmed what should be built

---

## Common CLI Commands

```bash
# Install dependencies (workspace root)
pnpm install

# Build everything, in dependency order (vcs-git -> core -> cli)
pnpm build

# Typecheck everything
pnpm typecheck

# Lint
pnpm lint

# Run all tests
pnpm test

# Run tests for one package
pnpm --filter @diffthread/core test

# Run the CLI locally against another repo (once analyze() is implemented)
pnpm --filter diffthread exec node dist/index.js analyze --base main --head HEAD

# Add a changeset (only if this change affects published package behaviour)
pnpm changeset

# Git status / diff
git status
git diff HEAD

# Create commit
git add <files> && git commit -m "message"

# Push (always to a feature branch -> PR against main, never directly to main)
git push -u origin <branch>
```

## Key Directories

- **Packages:** `packages/vcs-git/`, `packages/core/`, `packages/cli/`, `packages/web/`
- **Plans:** `.ai/plans/`

## Instructions

You are implementing changes from a plan. Follow this workflow:

### Phase 1: Load Context & Plan

1. If a plan name is provided, load `.ai/plans/{plan-name}.md`; if no name provided, list available plans in `.ai/plans/` and ask which to implement
2. Read and understand all implementation steps
3. Load the following context silently before writing any code:
   - `docs/ARCHITECTURE.md` — confirm the approach matches the agreed design; check package boundaries, pipeline stage order, and the VCS boundary
   - The linked ticket in `.ai/tickets/` (if referenced in the plan) — confirm acceptance criteria are understood
   - `CLAUDE.md` — recall conventions (strict TS, `exactOptionalPropertyTypes` pattern, file-per-concept layout, determinism, etc.)
   - **Skip files already read earlier in the current session** — reference from memory rather than re-reading
4. If the plan references a ticket or epic that cannot be found, or if any context appears to contradict the plan, flag it to the user before proceeding
5. **Convention pre-check** — before writing any code, explicitly confirm each of the following that applies to this plan. If any is unclear, resolve it now:
   - **VCS boundary:** does this plan touch `packages/core/src/pipeline/`? If so, confirm nothing past `parse-diff.ts` imports from `@diffthread/vcs-git` or references git-specific concepts — that logic belongs in `resolve-revisions.ts`, `parse-diff.ts`, or `vcs-git` itself.
   - **Schema contract:** does this plan add or change a type in `packages/core/src/types/`? Confirm whether the change is breaking and, if so, that `SCHEMA_VERSION` is bumped in the same change.
   - **Optional fields:** does this plan add an optional field to any type? Confirm the `exactOptionalPropertyTypes` pattern is followed — spread the key in only when the value is defined, never assign `undefined` directly.
   - **Determinism:** does this plan's logic involve sorting, grouping, or deduplication? Confirm tie-breaks are explicit and deterministic — no reliance on `Map`/`Set` iteration order, no `Date.now()`/`Math.random()` in pipeline code.
   - **CLI thinness:** does this plan touch `packages/cli/`? Confirm it stays argument-parsing + formatting only — any new analysis logic belongs in `core`.
   - **Fixtures:** does this plan add a fixture? Confirm it's a plain `base/`/`head/` folder pair (no committed `.git`) and is documented in `fixtures/README.md`.

### Phase 2: Verify Prerequisites

1. Check that all dependencies mentioned in the plan are satisfied
2. Verify the codebase state matches what the plan expects
3. If there are conflicts, alert the user before proceeding

### Phase 2b: Move to In Progress

Before writing any code, run the transition script for the ticket ID. This moves the ticket and plan to `in-progress/` and updates their `Status` and `Updated` fields in one step:

```bash
bash scripts/dt-transition.sh DT-XXX in-progress
```

If the linked epic is still in `pending/`, it is the first story being worked so the epic is now active — transition it too:

```bash
bash scripts/dt-transition.sh EP-XXX in-progress
```

### Phase 3: Implement Step by Step

1. Work through each implementation step in order
2. Update the plan file status as you complete each step:
   - Change step status from `Pending` to `In Progress` when starting
   - Change to `Done` when complete
3. Build after significant changes to catch errors early (`pnpm build`)
4. If a step fails, stop and report the issue

### Phase 4: Verify and Update Plan

1. Run `pnpm build`, `pnpm typecheck`, and `pnpm test` to verify no errors
2. Update the plan file's `Status` field to `Done` and add an entry to the Change Log
3. Provide a summary of completed changes

### Phase 5: Post-Implementation Prompt

Do NOT move the ticket to done or mark it closed yet. Use `AskUserQuestion` to ask what to do next:

> "Implementation complete for DT-XXX. What would you like to do next?"

- **Run the review gate** — run `/review DT-XXX` now
- **Open a PR, then run the review gate** — commit and push to a feature branch, open a PR against `main`, then run `/review DT-XXX`; the review gate will note the PR is already open rather than prompting to push again
- **I'll push manually** — leave changes uncommitted; the user will commit and push separately

If the user chooses **Run the review gate**: invoke `/review DT-XXX` immediately.

If the user chooses **Open a PR, then run the review gate**: commit all changed files with an appropriate Conventional Commits message, confirm the push with the user, push to a feature branch (never directly to `main`), open the PR, then invoke `/review DT-XXX` noting the PR is already open.

If the user chooses **I'll push manually**: list the files that were changed and confirm no commit was made.

### Phase 6: Close the Ticket (only after /review passes)

`/review` handles closing the ticket. Do not close it here.

## Output Format

As you work, provide progress updates:

```
## Implementing: {Plan Title}

[x] Step 1: {description} - Done
[>] Step 2: {description} - In Progress
[ ] Step 3: {description} - Pending

Current: Working on step 2...
```

After completion, present the Phase 5 `AskUserQuestion` prompt — do not print a static summary block.

## User Input

Plan to implement: $ARGUMENTS
