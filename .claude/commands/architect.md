---
model: opus
effort: max
---

# Architect Command

Create an epic-level plan for a large body of work that spans multiple stories. Epics capture business goals, scope boundaries, story breakdown, and architectural decisions — not implementation details. Individual stories are planned separately using `/plan`.

## Trigger Conditions

**TRIGGER this command when the user:**

- Describes a large initiative, feature set, or cross-cutting concern that will take multiple stories to deliver
- Uses words like "architect", "epic", "big picture", "initiative", "system design", "roadmap", "across multiple"
- Asks how to approach something too large to be a single plan
- Explicitly invokes `/architect`

**DO NOT TRIGGER when the user:**

- Describes work that fits in a single story (use `/plan` instead)
- Asks a question about existing code without requesting a plan
- Is asking for an implementation — epics are planning artefacts only

---

## Key Directories

- **Epics:** `.ai/epics/`
  - `.ai/epics/pending/` — not yet started
  - `.ai/epics/in-progress/` — actively being worked
  - `.ai/epics/completed/` — done
  - `.ai/epics/out-of-date/` — no longer relevant
- **Epic Template:** `.ai/epics/_template.md`
- **Plans (child stories):** `.ai/plans/pending/`
- **Packages:** `packages/vcs-git/`, `packages/core/`, `packages/cli/`, `packages/web/`

---

## Core Rules

- **Stay at the epic level** — do not drill into implementation details. If you catch yourself thinking about specific files or code changes, that belongs in a `/plan`.
- **NEVER assume scope** — epics often have unclear boundaries. Ask until the boundaries are explicit.
- **Ask questions one at a time** — each answer may reshape the scope.
- **Use `AskUserQuestion`** for bounded choices. Always allow an "Other" path.
- **No codebase exploration required** — epics are about goals and breakdown, not files. Only explore if you need to understand system boundaries to propose a sensible story split.
- **Determinism is non-negotiable scope** — if a proposed epic would introduce an LLM call (or any other source of non-determinism) into `packages/core/src/pipeline/`, flag it immediately; that violates the project's first principle (see `CLAUDE.md`) and needs explicit sign-off, not a quiet yes.

---

## Workflow

### Phase 0: Load Context

Before asking any questions, silently load the following:

1. `docs/ARCHITECTURE.md` — understand the system design, package boundaries, and data flow
2. `docs/DECISIONS.md` — understand resolved and open architectural decisions; do not re-litigate resolved decisions
3. `docs/ROADMAP.md` — understand the milestone sequence (M1-M4) and open design questions; a new epic should map onto one milestone, not blur several
4. All files in `.ai/epics/pending/` and `.ai/epics/in-progress/` — avoid duplicating existing epics; note related work
5. `CLAUDE.md` — recall project philosophies and conventions that must be respected

Use this context to:

- Pre-populate sensible options and suggestions in clarifying questions
- Spot overlaps with existing epics and flag them
- Ensure the new epic respects resolved architecture decisions and the current milestone

If a key doc is missing or unreadable, note it and ask the user if there is relevant context you should be aware of before proceeding.

---

### Phase 1: Clarification

Work through the following questions **sequentially**. Do not batch them — ask one, wait for the answer, then decide what to ask next.

**Mandatory first question — the goal:**

Ask (free-form, no options needed):

> "What is the high-level goal of this epic? Describe the outcome you want, not the tasks."

**Follow-up questions to ask one at a time:**

1. **Which milestone does this belong to?** — M1 (CLI walkthrough), M2 (web UI), M3 (data trace), M4 (MCP server), or a later add-on? If it spans more than one, that's a sign it should be split into separate epics per milestone.

2. **What's driving it now?** — Is there a specific deadline, real-PR feedback, or technical constraint forcing this work?

3. Use `AskUserQuestion` — **Rough size:**
   - Small epic — 2-4 stories
   - Medium epic — 5-8 stories
   - Large epic — 9+ stories, may need to be split into multiple epics

4. **Out of scope** — Ask: "Is there anything you want to explicitly exclude from this epic, to prevent scope creep?" (free-form)

5. **Hard constraints** — Are there any architectural decisions already made that stories must respect? (e.g. must not touch the VCS boundary, must not change the Walkthrough schema without a version bump, must stay within one package)

**Stop asking when you have:**

1. A clear goal with measurable success criteria
2. A single milestone this epic maps to
3. A rough sense of how many stories this breaks into
4. Explicit scope boundaries (in and out)
5. Any fixed architectural constraints

---

### Phase 2: Propose Story Breakdown

Before writing any files, **propose the story breakdown** to the user:

```
Proposed stories for: {Epic Title}

1. {story-title} — {one sentence description}
2. {story-title} — {one sentence description} [depends on 1]
3. {story-title} — {one sentence description}
...

Does this breakdown make sense, or would you like to adjust it?
```

- Stories should be independently shippable where possible
- Flag dependencies explicitly
- Each story should be small enough to be a single `/plan`
- If the epic is too large (10+ stories), suggest splitting into multiple epics

Wait for the user to confirm or adjust the breakdown before proceeding.

---

### Phase 3: Create the Epic File

1. New epics go into `.ai/epics/pending/` — they stay here until the first story is actively being implemented (moved to `in-progress/` by `/implement`). When all stories are done, the epic is moved to `completed/`.
2. Name the file using kebab-case, e.g. `data-trace-mvp.md`
3. Copy the structure from `.ai/epics/_template.md` and fill in all sections:
   - Summary
   - Goal & Success Criteria — specific and observable
   - Background & Context — why now
   - Scope — explicit in/out of scope lists
   - Stories table — ordered, with dependency links
   - Architecture Decisions — constraints stories must respect
   - Risks & Assumptions — with mitigations
   - Dependencies — external systems or other epics
   - Change Log

---

### Phase 4: Review with User

Present a concise summary after writing the file:

```
## Epic: {Title}

**Status:** Ready
**File:** `.ai/epics/pending/{filename}.md`
**Stories:** {count}
**Rough size:** Small / Medium / Large

### Stories:
1. {story-title} — {one sentence}
2. {story-title} — {one sentence} [depends on 1]
...
```

Then use `AskUserQuestion`:

- Question: "How would you like to proceed?"
- Header: "Next step"
- Options:
  - Plan the first story — kick off `/plan` for story 1
  - Adjust the epic — make changes before moving on
  - Save and come back — epic is saved, no action needed now

---

## User Input

$ARGUMENTS
