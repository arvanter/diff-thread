# Context graph depth: asymmetric, bounded, frontier-marked

- **Status:** Accepted
- **Date:** 2026-11-20.
- Partly superseded by [0028 Context depth: incoming depth 2, frontier symbols carry their location](0028-context-depth-incoming-depth-2-frontier-symbols-carry-their-location.md): incoming depth is now 2
- Partly superseded by [0048 Context caps: measured values](0048-context-caps-measured-values.md): the open cap values: the caller cap is 5 and the total cap 200
- Partly superseded by [0043 Context expansion: how the graph grows around a change](0043-context-expansion-how-the-graph-grows-around-a-change.md): level 1 is admitted in full even past the total cap, and only symbols cut by a limit are frontier
- Partly superseded by [0072 Exploring past the frontier is not in M2's web UI](0072-exploring-past-the-frontier-is-not-in-m2-s-web-ui.md): exploring past the frontier is not in M2's web UI

## Context and Problem Statement

**Why:** outgoing hops are cheap (walk one declaration body) and are what
link changed code through unchanged code into one story; incoming hops
are a repo-wide reference search per symbol and fan out fast. Frontier
markers keep truncation honest (never silent) and give M2/M4 a hook for
"fog of war" exploration without making M1 output non-static.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** around each changed symbol, load unchanged context
**3 hops outgoing** (callees) and **1 hop incoming** (callers), with a
per-symbol caller cap and a total context-symbol cap. Expansion is
breadth-first in the deterministic tie-break order. Any symbol whose
neighbours weren't loaded (depth limit or cap) is marked as **frontier**
with a reason. Stories may connect two changed symbols through unchanged
intermediates ("via" paths); context symbols never become full steps.
Interactive exploration beyond the frontier is M2 (web UI) / M4 (MCP),
not M1.

## More Information

**Open:** exact cap values, and whether incoming depth goes to 2 — set by
the M1 feasibility spike (DT-002) and story DT-004's plan.
