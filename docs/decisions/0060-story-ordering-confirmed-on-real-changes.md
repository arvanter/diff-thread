# Story ordering: confirmed on real changes

- **Status:** Accepted
- **Date:** 2026-12-15 (DT-008).

## Context and Problem Statement

**Why:** the alternatives to these rules would change some stories, but the
user found no story that read wrongly under the current ones. The problems
found were missing links and display, not order; they are in the findings
of DT-008 (#38).

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** the story order stays as DT-005 built it (user decisions,
2026-12-15). Six real changes, four PRs and two commits from an Angular
repo, a Node repo and DiffThread itself, all read naturally to the user.

- **Cycle rule: confirmed.** A cycle that nothing outside reaches starts at
  its first member in symbol order. It was judged on a real cycle of six
  symbols. That case is a commit: no merged PR scanned had a cycle the
  rule decides.
- **Two paths that share a first call site: kept.** The tie is still
  broken by the next hop's position. No tie between positioned calls
  appeared in 130 runs over merged PRs; only template links, which have no
  position, tie.
- **Removed symbols: kept.** They still sort by their line in the old code.
- **Own-story threshold: kept at 3,** with type use and references
  counting as well as calls.
- **Near-identical stories are not grouped.** A third of the merged PRs
  have three or more, but they read well, because each follows its own use
  case.
- **Locale strings stay unlinked for now.** This settles the follow-up
  deferred in "Angular templates and styles: linked resources". A third of
  the merged PRs change a locale file and 64% of the changed keys appear
  literally in story code, so linking them is possible later.
- **The `templateUrl`-in-a-constant warning keeps its scope:** it never
  appeared.
