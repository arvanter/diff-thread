# Ticket Command

Create a structured ticket for a unit of work. Tickets are the "what and why"; the implementation plan (`/plan`) is the "how". Every piece of planned work should start as a ticket.

## Ticket Types

| Type        | Description                                                                             | Has children? | Has plan?                   |
| ----------- | --------------------------------------------------------------------------------------- | ------------- | --------------------------- |
| **Feature** | Parent ticket grouping related Stories and Tasks                                        | Yes           | No — plans live on children |
| **Story**   | User-facing behaviour; child of a Feature                                               | No            | Yes                         |
| **Task**    | Technical work with no direct user output (setup, config, refactor); child of a Feature | No            | Yes                         |
| **Bug**     | Something broken or behaving incorrectly                                                | No            | Yes                         |
| **Spike**   | Time-boxed research to inform future work                                               | No            | Yes                         |

## Key Directories

- **Tickets:** `.ai/tickets/`
  - `.ai/tickets/pending/` — not yet started
  - `.ai/tickets/in-progress/` — actively being worked
  - `.ai/tickets/done/` — complete
  - `.ai/tickets/cancelled/` — abandoned or rejected
- **Ticket Template:** `.ai/tickets/_template.md`
- **Epics:** `.ai/epics/`
- **Plans (implementation detail):** `.ai/plans/pending/`

## Ticket ID Generation

Before asking any questions, scan all files across `.ai/tickets/` (all subfolders) for filenames matching `DT-NNN-*.md`. Find the highest `NNN` and increment by 1. If no tickets exist, start at `DT-001`. Zero-pad to 3 digits. Reserve this ID for the ticket you are about to create.

## Context Loading

Before asking any questions, also read:

- All files in `.ai/epics/pending/` and `.ai/epics/in-progress/` — to suggest epics as options
- All files in `.ai/tickets/pending/` and `.ai/tickets/in-progress/` — to suggest parent Features and spot dependencies
- `docs/ARCHITECTURE.md` — to inform acceptance criteria and note relevant design/package-boundary constraints
- `docs/DECISIONS.md` — to avoid creating tickets that contradict resolved decisions; flag any open decisions this ticket may need to resolve
- `docs/ROADMAP.md` — to check whether this ticket belongs to the current milestone (M1) or is scope creep into a later one
- `CLAUDE.md` — to ensure acceptance criteria align with project philosophies (deterministic, honest about gaps, human-first)

Use this context to pre-populate suggestions for each question below. If key context is missing or ambiguous, ask the user before proceeding.

---

## Trigger Conditions

**TRIGGER this command when the user:**

- Asks to create a ticket, story, task, feature, or bug
- Describes a piece of work that needs to be tracked
- Explicitly invokes `/ticket`
- Selects "Create a ticket" from another command's prompt

**DO NOT TRIGGER when the user:**

- Wants to jump straight to implementation (use `/plan` then `/implement`)
- Is asking a question about existing code without requesting a change

---

## Core Rules

- **Batch standard metadata** — ask type, title, priority, and parent/epic together in a single prompt with recommended defaults pre-selected; the user overrides only what they want to change
- **Ask content and technical questions one at a time** — user story, acceptance criteria, and out-of-scope items require free-form thought and may depend on each other; ask these sequentially
- **Suggest inputs for every question** — based on context loaded above; never ask a blank question if reasonable suggestions can be made
- **Use `AskUserQuestion`** for bounded choices, always showing the most likely option first
- **Acceptance criteria must be testable** — rewrite vague criteria as observable behaviours before confirming; for anything touching `packages/core/src/pipeline/`, prefer criteria phrased against the `Walkthrough` output (e.g. "the fixture's story contains steps in order X, Y, Z") over implementation details
- **One ticket = one shippable unit of work**

---

## Workflow

### Phase 0: Load Context

Before asking anything:

1. Determine the next ticket ID
2. Read existing epics and tickets
3. Note relevant architecture constraints and current milestone

---

### Phase 1: Clarification

#### Step 1 — Metadata (ask all at once)

Use a single `AskUserQuestion` call with up to 4 questions covering type, title, priority, and parent/epic. Pre-populate each with the most likely recommendation based on loaded context:

- **Type** — infer from the user's description (e.g. user-visible change → Story, config/setup → Task, broken behaviour → Bug). Show all options with the inferred type first.
- **Title** — suggest a concise title derived from the user's input.
- **Priority** — infer from type (Bug → High, setup Task → Medium, Story → High if it's core M1 work, else Medium).
- **Parent / Epic** — list open Feature tickets and epics from context. Default to "Standalone" if none exist or none clearly apply.

The user selects or overrides. Only ask a follow-up metadata question if the answer changes the scope of another field (e.g. selecting a parent Feature that implies a different priority).

---

#### Step 2 — User Story / Problem Statement

Ask based on type (free-form, one question):

- **Feature / Story:** "Describe the user story. Format: _As a [user], I want [action] so that [outcome]._"
  - Suggest based on the title. Example:
    > _Suggestion: "As a reviewer, I want the walkthrough to show shared helpers only once so that I don't review the same diff twice."_

- **Task:** "Describe the technical need or goal for this task."
  - Suggest based on title and architecture context.

- **Bug:** "Describe the broken behaviour. What happens vs. what should happen?"

- **Spike:** "What question does this spike need to answer?"

---

#### Step 3 — Acceptance Criteria

Present a suggested checklist of testable, observable criteria derived from the title and user story — do not ask the user to describe them from scratch. Show the list and ask:

> "Do these acceptance criteria look right, or would you like to adjust them?"

Always suggest at least one criterion based on the type and title. Examples:

- Story: "Running `diffthread analyze` against the `shared-helper` fixture produces exactly one story containing the helper's full diff, and a `shared-ref` in the other story"
- Task: "`pnpm build` and `pnpm typecheck` pass with no errors across all packages"
- Bug: "The reported incorrect story order no longer occurs against the reproduction fixture/PR"

For **Features**, acceptance criteria should be high-level outcomes, not implementation details. Each criterion will typically map to a child Story or Task.

---

#### Step 4 — Out of Scope (optional)

Ask: "Is there anything that might seem related but should explicitly NOT be part of this ticket?"

Suggest based on context — e.g. if creating a ticket for story ordering, suggest:

> _Suggestion: cycle detection, shared-symbol ownership (if those are separate tickets), the web UI rendering of the story_

If the user says nothing, skip this section in the file.

---

### Phase 2: Create the Ticket File

1. Use the pre-determined ticket ID
2. Save to `.ai/tickets/pending/` — tickets move to `in-progress/` when `/implement` starts, and to `done/` after the review gate passes
3. Filename: `DT-NNN-short-kebab-title.md` (e.g. `DT-004-shared-symbol-ownership.md`)
4. Fill in all sections from `.ai/tickets/_template.md`
5. If this is a **Story or Task** with a parent Feature, open the parent ticket file and add this ticket's ID and title to its **Children** table
6. Leave the **Plan** section as a placeholder for Features; for all other types it will be populated when `/plan` is run

---

### Phase 3: Review with User

Present a concise summary:

```
## Ticket Created: DT-NNN — {Title}

**Type:** {type}  **Priority:** {priority}  **Status:** Pending
**File:** `.ai/tickets/pending/DT-NNN-short-title.md`
{**Parent:** DT-XXX — Title  (if applicable)}

### Acceptance Criteria:
- [ ] {criterion 1}
- [ ] {criterion 2}
...
```

Then use `AskUserQuestion`:

- Header: "Next step"
- Question: "How would you like to proceed?"
- Options (tailor based on type):
  - For **Feature**: "Plan the stories — run `/plan` to break this feature into child tickets"
  - For **Story / Task**: "Plan it now — run `/plan` for this ticket"
  - Create another ticket
  - Done for now — ticket is saved, no action needed

---

## User Input

$ARGUMENTS
