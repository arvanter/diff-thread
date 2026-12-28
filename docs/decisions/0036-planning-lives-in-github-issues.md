# Planning lives in GitHub Issues

- **Status:** Accepted
- **Date:** 2026-12-05.
- Partly superseded by [0105 The workflow needs no particular tool](0105-the-workflow-needs-no-particular-tool.md): the bookkeeping on the board is not tied to a tool

## Context and Problem Statement

**Why:** issues, PRs and the board sit in one place, a PR closes its
ticket and plan when it merges, and the planning becomes visible to
contributors once the repo is public, without anyone needing the repo
checked out. The plugin's GitHub mode does the bookkeeping. The stages
are unchanged, but a ticket now closes when its PR merges rather than in
a final commit, and the close-out after the merge commits nothing.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** designs, epics, tickets and plans are GitHub issues on the
`Stones-Projects` "DiffThread" Project board, managed through the
workflow plugin's GitHub tracker mode. Titles keep the project IDs
(`[DT-012] …`, `[EP-001] Epic: …`), a plan is a sub-issue of its ticket,
and a ticket a sub-issue of its epic. Type and priority are labels, and
status is the issue's open or closed state plus the board's Status
column, with the body's `**Status:**` line kept in step. The `.ai/`
folder holds only the local, gitignored scratch folder. This replaces the
earlier plan to copy planning into a Trello board before going public.
