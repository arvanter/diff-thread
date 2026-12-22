# The first caller search freezes the event loop once per side

- **Status:** Accepted
- **Date:** 2026-12-10 (DT-004b planning).

## Context and Problem Statement

**Why:** a worker would need the Projects rebuilt on its side of the
boundary, doubling memory and load time to save a few seconds of
unresponsiveness once per run.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** the language service's first `findReferences` on a side
builds its program and checker synchronously, which blocks the event loop
for a few seconds on a large program (2.8–4.9 s in the DT-002 spike). This
is accepted: it happens at most once per side (base only when a removed
symbol needs callers), Ctrl-C is honoured as soon as it ends, and the CLI's
existing "cleaning up" message appears then. A worker thread was
rejected.
