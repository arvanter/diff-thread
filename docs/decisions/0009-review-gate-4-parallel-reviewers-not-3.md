# Review gate: 4 parallel reviewers, not 3

- **Status:** Accepted
- **Date:** 2026-11-16.
- Partly superseded by [0105 The workflow needs no particular tool](0105-the-workflow-needs-no-particular-tool.md): the review is not tied to a tool, and its four perspectives are written down in the repo

## Context and Problem Statement

**Why:** determinism is DiffThread's first-listed principle — a dedicated
pass for unstable sort order, `Map`/`Set` iteration-order leaks,
`Date.now()`/`Math.random()` in pipeline code, and floating
hunk-matching heuristics catches a class of bug the other three
reviewers aren't specifically looking for.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** the `/review` command's reviewer set adds a **Determinism
Auditor** to the 3 shared reviewers of the workflow plugin (QA
Auditor, Adversarial Engineer, Architecture Guard).
