# DiffThread never runs package install or restore

- **Status:** Accepted
- **Date:** 2026-12-02 (DT-002).

## Context and Problem Statement

**Why:** install and restore are slow, need network access and
credentials, can run scripts from the repo, and change the user's machine.
A review tool cannot rely on any of that. Extends "Read-only toward the
reviewed repo".

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** DiffThread never runs `npm install`, `dotnet restore` or any
other package install, restore or build command, in the reviewed repo or
in its worktrees. It reuses what the user's checkout already has; when
that is missing, it reports a clear error.
