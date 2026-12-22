# Analysis performance: two full Projects are affordable (roadmap Q3)

- **Status:** Accepted
- **Date:** 2026-12-02 (DT-002).

## Context and Problem Statement

**Why:** measured by the DT-002 spike on two real repos: base + head load
in 6.8–9.5 s (14.8 s with full checking) under 1 GB; reference search
3–7 ms median per symbol after a one-off 3–5 s warm-up; a 100-symbol PR
projects to 12–21 s end to end. Resolves roadmap open question 3.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** M1 loads base and head as two full ts-morph Projects with
package type declarations, and searches references per symbol. No
optimisation work in M1. If it is ever needed, the first candidate is
sharing `node_modules` declarations between the two Projects, which are
over 90% of each.
