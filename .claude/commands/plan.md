---
model: opus
effort: max
---

# Plan Command

Create a high-level implementation plan for a ticket or feature request, with structured clarification before any assumptions are made. Plans capture intent, logic, and critical decisions — not line-by-line code. The actual implementation is sorted out when the plan is executed.

## Key Directories

- **Packages:** `packages/vcs-git/`, `packages/core/`, `packages/cli/`, `packages/web/`
- **Plans:** `.ai/plans/`
  - `.ai/plans/pending/` — not yet started
  - `.ai/plans/in-progress/` — actively being worked
  - `.ai/plans/completed/` — done
  - `.ai/plans/out-of-date/` — no longer relevant
- **Plan Template:** `.ai/plans/_template.md`

## Trigger Conditions

**TRIGGER this command when the user:**

- Asks to plan, design, or think through a change before implementing it
- Uses words like "plan", "let's plan", "can we plan", "design", "how should we approach", "what's the best way to"
- Describes a feature or fix but hasn't asked to implement it yet
- Explicitly invokes `/plan`

**DO NOT TRIGGER when the user:**

- Asks a question about existing code without requesting a change
- Asks to implement something directly (use `/implement` instead)
- Is already mid-implementation in the current conversation

---

## Core Rules

- **NEVER assume anything that isn't trivially obvious** — if there is any doubt, ask.
- **Infer standard fields from the ticket** — when a linked ticket exists, derive change type, scope, and constraints from it; batch-confirm these inferences alongside any remaining standard questions in a single prompt rather than asking one by one.
- **Ask technical and non-trivial questions one at a time** — approach decisions, edge cases, and architectural choices that cannot be inferred from the ticket must be asked sequentially, since each answer may reshape what comes next.
- **Use `AskUserQuestion`** for any question that has a bounded set of sensible choices. Always include an "Other" path (the tool does this automatically).
- **Do not proceed to exploration until clarification is complete.**
- **No code in plans** — steps describe logic, intent, and gotchas. Code belongs in the implementation.
- **Determinism and the VCS boundary are non-negotiable** — if a plan would introduce non-determinism into `packages/core/src/pipeline/`, or would make anything past `parse-diff.ts` depend on `@diffthread/vcs-git` or git-specific concepts, stop and flag it explicitly rather than quietly working around it.

---

## Workflow

### Phase 0: Load Context

Before asking any questions, silently load the following:

1. `docs/ARCHITECTURE.md` — understand the package boundaries, pipeline stage order, and the data model relevant to this plan
2. `docs/DECISIONS.md` — check for resolved decisions that constrain the approach; do not re-litigate them
3. `docs/ROADMAP.md` — check the open design questions (story ordering with cycles, shared-symbol ownership, dual type-checking performance, signature-change blast radius) — if this plan touches one of them, it must either resolve it or explicitly note it's deferring it, not silently pick an answer
4. All files in `.ai/epics/pending/` and `.ai/epics/in-progress/` — identify which epic this plan belongs to
5. All files in `.ai/tickets/pending/` and `.ai/tickets/in-progress/` — find the ticket this plan is for; check for related or dependent tickets
6. `CLAUDE.md` — recall project philosophies and conventions (deterministic, honest about gaps, VCS boundary, etc.)

Use this context to:

- Pre-populate sensible defaults and suggestions in clarifying questions
- Identify constraints the plan must respect (e.g. the VCS boundary, the `Walkthrough` schema contract)
- Flag any dependencies or risks based on related tickets or open architectural decisions
- **Identify which conventions from CLAUDE.md apply to this plan** and call them out explicitly in the Implementation Steps so the implementer cannot miss them. At minimum, check:
  - Does this touch `packages/core/src/pipeline/`? → note which stage(s), and confirm nothing past `parse-diff.ts` would need to import from `@diffthread/vcs-git`
  - Does this add or change a type in `packages/core/src/types/`? → note whether `SCHEMA_VERSION` needs bumping (breaking change) and which other types reference it
  - Does this add a fixture? → note it must be a plain `base/`/`head/` folder pair per `fixtures/README.md`, and the scenario it covers must not duplicate an existing fixture
  - Does this add an optional field to a type? → note the `exactOptionalPropertyTypes` pattern (spread the key in only when defined, never assign `undefined` directly)
  - Does this touch `packages/cli/`? → confirm it stays "thin" — argument parsing and `Walkthrough` formatting only, no analysis logic
  - Could this introduce non-determinism (iteration order, timestamps, randomness) into pipeline output? → note the specific place and how determinism is preserved

If a relevant ticket or related context cannot be found, ask the user before proceeding: _"I couldn't find a ticket for this work — is there one I should link to, or shall I plan this as standalone?"_

---

### Phase 1: Clarification

#### Step 1 — Batch standard fields (infer from ticket where possible)

When a linked ticket exists, read it and infer:

- **Change type** — from the ticket type and summary (Story → New Feature, Bug → Bug Fix, etc.)
- **Scope** — from the acceptance criteria and out-of-scope list
- **Constraints** — from the ticket notes and any referenced architecture decisions

Present these inferences to the user in a single `AskUserQuestion` call (up to 4 questions) alongside any remaining standard fields that cannot be confidently inferred. Mark inferred values as recommended. The user confirms or overrides.

If no ticket exists, ask change type and scope together in one batched prompt.

#### Step 2 — Technical questions (ask one at a time)

After confirming standard fields, ask any technical or non-trivial questions sequentially:

- Approach decisions (e.g. "Should cycle detection break the cycle at the first repeated symbol, or at the symbol with the most incoming edges?")
- Edge cases the ticket does not resolve
- Whether this plan is meant to resolve one of `docs/ROADMAP.md`'s open design questions, and if so, what the resolution is
- Anything that would materially change the implementation steps if answered differently

**Continue until you have confidence about:**

1. What exactly needs to be built or changed (no vague scope)
2. Which pipeline stage(s) or package(s) this touches
3. Whether the `Walkthrough` schema changes (and if so, whether it's breaking)
4. Whether existing behaviour will change (compatibility risk for consumers of `@diffthread/core`'s API)
5. Any hard constraints (VCS boundary, must-not-break list, related plans, etc.)

**If at any point the user gives an ambiguous answer, ask a follow-up before moving on.**

---

### Phase 1b: Breakdown Assessment

After clarification, **before exploring the codebase**, assess whether this work should be one plan or multiple.

Ask yourself:

- Does this work span multiple independent concerns that could be merged separately? (e.g. a new pipeline stage + the CLI formatting that consumes it)
- Could one part be delivered and used before the others are done?
- Are there parts with very different risk profiles? (e.g. a new fixture vs. a change to `findEntryPoints`' ordering logic)
- Would the implementation steps exceed ~7-10 meaningful steps?

If **any** of the above are true, use `AskUserQuestion`:

- Question: "This work looks like it could be split into [X] separate plans. How would you like to approach it?"
- Header: "Breakdown"
- Options:
  - Split into separate plans — create one plan file per logical unit
  - Keep as one plan — cover everything in a single file
  - Let me decide — show me the proposed split first

If the user chooses **Split**, propose the breakdown clearly before creating any files:

```
Proposed split:
1. {plan-name-1} — {one sentence description}
2. {plan-name-2} — {one sentence description}
...

Does this split make sense, or would you like to adjust it?
```

Wait for confirmation before proceeding. Each sub-plan gets its own file in `.ai/plans/pending/` and its Dependencies section should reference the others where ordering matters.

---

### Phase 2: Explore the Codebase

Only start exploration once all clarifying questions are answered.

1. Use the Explore agent to find relevant files and understand existing patterns — in particular, read the pipeline stage(s) this plan touches in full, since each stage file's doc comment states its contract
2. Identify all files that will need modification
3. Note the existing conventions (file-per-concept layout, discriminated unions for `Edge`/`StoryStep`, etc.)
4. Identify dependencies and potential side effects, especially across the `vcs-git` → `core` → `cli` dependency chain

---

### Phase 3: Create the Plan File(s)

1. New plans go into `.ai/plans/pending/` — plans move to `in-progress/` when `/implement` starts, and to `completed/` after the review gate passes
2. Name each file using kebab-case, e.g. `cycle-detection-tie-break.md`
3. If splitting, create one file per logical unit. In the Dependencies section of each, list the other plans it depends on.
4. Copy the structure from `.ai/plans/_template.md` and fill in **all sections**:
   - Summary (1-2 sentences)
   - Problem Statement (what and why)
   - Impact table (severity, affected areas, risk if not fixed)
   - Solution Overview (high-level approach)
   - Implementation Steps — ordered list of what needs to happen; describe logic and intent, highlight non-obvious decisions or gotchas; **no code snippets**
   - Files to Change table (file path + change type only)
   - Testing Checklist
   - Rollback Plan
   - Dependencies (including sibling plans if split)
   - Change Log (created entry)

---

### Phase 4: Review with User

Present a concise summary **after** writing the file(s):

**Single plan:**

```
## Plan: {Title}

**Status:** Pending
**File:** `.ai/plans/pending/{filename}.md`
**Files to modify:** {count}
**Complexity:** Low / Medium / High

### Key Steps:
1. {step 1}
2. {step 2}
...
```

**Multiple plans:**

```
## Plans Created

1. `{filename-1}.md` — {one-line summary} ({complexity})
2. `{filename-2}.md` — {one-line summary} ({complexity}) [depends on 1]
...

All saved to `.ai/plans/pending/`
```

Then use `AskUserQuestion` to get a final confirmation:

- Question: "How would you like to proceed?"
- Header: "Next step"
- Options:
  - Implement now — start working through the plan steps
  - Adjust the plan — make changes before implementing
  - Save and come back — plan is saved, no action needed now

---

## User Input

$ARGUMENTS
