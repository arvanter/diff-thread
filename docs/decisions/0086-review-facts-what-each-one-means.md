# Review facts: what each one means

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-027).
- Partly superseded by [0096 No changed test](0096-no-changed-test.md): there are five kinds of fact, and `findFacts` also reads what the changed tests import

## Context and Problem Statement

**Why:** the web UI marks a card with facts a reviewer can check against
the code. They are analysis, so core works them out once and the overview,
the map and any later reader show the same answer. Part of what they need
never reaches the Walkthrough: past five callers a symbol only has a count.

## Considered Options

**Rejected:**

- working the facts out in the page: every reader would need the same
  rules, and the callers past the cap are not in the Walkthrough;
- fields on `Step`: a symbol with a removed and an added change has two
  steps, and a circle belongs to a link, not to a step;
- finding circles by walking each story's own path, as the circle rule in
  the [DS-001 technical design](../designs/DS-001-web-ui-for-understanding-a-change-technical.md)
  (TD6) can be read: a story skips unchanged code and stops at a symbol that
  has a story of its own, so circles would be missed;
- links from both the old and the new code: together they can draw a
  circle that neither version has;
- the shortest path over all links, also TD6's words: it can run through a
  changed symbol shown earlier, which lists that symbol's circle a second
  time and hides the one that closes here;
- a "warning" flag on a fact: which facts warn is the page's choice.

## Decision Outcome

**Decision:** the stage `findFacts` runs last and gives
`Walkthrough.facts`, one flat list of facts about changed symbols, sorted
by kind, then symbol, by code point; circles by the symbol they close at,
then the start of the closing link. Schema 0.15.0.

- **`callers-not-updated`:** a `signature-changed` symbol with at least one
  direct caller that did not change. Direct callers are hop 1 of
  [0046 Affected by a signature change](0046-affected-by-a-signature-change.md),
  so there is one rule for who is a caller, and callers the cap hides count
  too. A caller in a file set aside as `generated` or `config` changed as
  well, so it does not count; one in a file that was only renamed, or that
  was only reformatted, does.
- **`circular-dependency`:** a circle of two or more symbols, at least one
  of them changed, over `call` and `reference` edges with a use in the new
  code. Type-only links don't count, although story order follows them.
  - A circle closes at the link back to the first of its changed symbols
    the stories show in full, so each circle closes at exactly one link.
  - Each closing link gives one fact, with the link and a path that starts
    and ends at that symbol. Of several circles that close at one link, the
    shortest is given; of equally short ones, the first when compared symbol
    by symbol in the symbol order of
    [0052 Story ordering: entry points, steps and via](0052-story-ordering-entry-points-steps-and-via.md).
    An unchanged symbol's column is not in the graph and counts as 0, so it
    comes before a changed one further along its line, and two unchanged
    ones on one line go by name.
- **`gap`:** a changed symbol that starts an entry of `unresolvedEdges`.
- **`widely-used`:** a changed symbol with three or more users, with their
  number: the distinct symbols with a use of it in the new code, plus the
  callers the cap hides. So the number can be counted again from
  `edgeUses` and `hiddenCallers`. Changed and unchanged code, uses as a type
  only, templates and members of the same class all count. A removed
  symbol's users are those in the old code. An unchanged symbol never has
  the fact, since its callers are not fully searched.

`buildChangeGraph` returns every direct caller of each changed symbol for
the run only, and never in the Walkthrough. `findFacts` throws, as a
pipeline bug, when a changed symbol is in no story, or when a listed circle
runs through a symbol that is neither changed nor in `context.symbols`.

### Consequences

**Known limits:**

- Circles are looked for in the code the Walkthrough holds, so one that
  leaves the context limits of
  [0043 Context expansion: how the graph grows around a change](0043-context-expansion-how-the-graph-grows-around-a-change.md)
  is missing.
- One circle is listed per closing link. A changed symbol that is only in a
  longer circle closing at the same link is on none of the listed paths, so
  a symbol without this fact can still be in a circle.
- The closing link can be the one a story arrived by.
- An Angular class links to its own template, so a component can form a
  circle on its own: `save` reads `log`, whose initializer names the class,
  whose template calls `save`.
- A class has no link to its own fields, so two services that only inject
  each other give no circle.
- `typeof x` in a type is a `reference`
  ([0070 Uses: where each link and gap sits](0070-uses-where-each-link-and-gap-sits.md)),
  so a circle that only such types make can be listed.
- `callers-not-updated` follows from any signature change and any kind of
  use, so it is also given when no caller has anything to change: an
  interface that gains an optional field and is only named as a type, or a
  class whose decorator was edited, since decorators are part of its
  signature.
- A class without a constructor of its own is a direct caller of the one it
  inherits. While it stays unchanged, that constructor has
  `callers-not-updated` even when every `new` of the class was updated.
- `new X()` links to `X`'s constructor when it has one, so code that only
  creates an `X` is not a direct caller of the class. A function that moved
  to another file with a new signature is a removed and an added symbol,
  so neither has `callers-not-updated`.
- No search is made for the users of a file's loose code (`<module>`) or of
  a template or styles file that several classes share, so `widely-used`
  can be missing or its number too low for those.
- For a symbol removed and added again in one change, the callers the cap
  hides can include some that only the old code had.
- A template or styles file that several classes share is a direct caller
  of each of them, as in 0046. Its link back to a class has no use, so it
  is not counted as a user when the Walkthrough shows it; past the caller
  cap it is part of `hiddenCallers`, and so of the number. On its own it
  can give a class `callers-not-updated`, though it has nothing to change.
- A caller the reference search can't propose is missing from the direct
  callers. It is missing from the users too, unless its own code is walked
  (it is changed, or on an outgoing path), which makes the link.
- A test file is never a caller or a user
  ([0055 Test files are outside the graph](0055-test-files-are-outside-the-graph.md)).
