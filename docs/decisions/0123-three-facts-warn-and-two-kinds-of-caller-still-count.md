# Three facts warn, and two kinds of caller still count

- **Status:** Accepted
- **Date:** 2026-12-31 (DT-042).

## Context and Problem Statement

**Why:** the [DS-001 design](../designs/DS-001-web-ui-for-understanding-a-change.md)
(D7) lets three facts warn, chosen on a mockup of 12 cards: a mark that most
cards carry says nothing. And
[0086 Review facts: what each one means](0086-review-facts-what-each-one-means.md)
has known limits where a fact is true but asks nothing of the reviewer. Both
were to be judged on real changes, and six from two private repositories were
counted. Of 358 changed pieces 27 had a warning, and at least 113 had any of
the five facts: on one change `no-changed-test` could not be given. The limits
were also counted on the 29 changes the six were picked from.

## Considered Options

**Rejected:**

- all five facts warn: about a third of the pieces or more would have a warning;
- "callers not updated" as a plain fact: it also marks code whose callers
  should be looked at, such as a function that gained an option;
- gaps as a plain fact: a gap says where a reviewer has to look for themselves;
- rules for the two callers below: neither was the only reason for any of the
  77 `callers-not-updated` facts in those 29 changes.

## Decision Outcome

**Decision:** `callers-not-updated`, `circular-dependency` and `gap` are the
warnings. For `callers-not-updated`, a template or styles file that several
classes share still counts as a caller of each class, and a class without a
constructor of its own as a caller of the one it inherits.

### Consequences

**Known limits:** the changes come from only two repositories, so another
codebase can have more warnings, or have the two callers more often.
