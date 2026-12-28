# Decisions: one MADR record each, with an index and an archive

- **Status:** Accepted
- **Date:** 2026-12-21 (DT-011).
- Partly superseded by [0085 The repo moved to `arvanter/diff-thread` with a rewritten history](0085-the-repo-moved-to-arvanter-diff-thread-with-a-rewritten-history.md): an accepted record may also be edited to remove a private name, or to correct an issue number or link that a repository move changed
- Partly superseded by [0105 The workflow needs no particular tool](0105-the-workflow-needs-no-particular-tool.md): when the index, a record and the archive are read is not tied to the commands of a tool

## Context and Problem Statement

**Why:** every workflow command (design, architect, ticket, plan,
implement, review) loaded `docs/DECISIONS.md` in full. It had reached
2,417 lines, about 36,000 tokens, holding 70 entries, and it grew with
every ticket, so a growing share of every session went to decisions that
didn't apply to the work. It was also hard to read: 35 notes inside 18
older entries, each marked "superseded in part", wrote the newer rule into
the old entry, so the rule that held was spread over an entry, its notes
and the entries they pointed to (how far the analysis looks around a
change was spread over five). That broke the usual practice for decision
records: an accepted record is never changed except its status, a change
is a new record, and the old one links to it.

## Considered Options

**Rejected:**

- living rules files beside the records, a hybrid of the two: strict
  records, one per decision, were chosen;
- an ADR tool such as adr-tools, adr-log or log4brains: the index is kept
  by hand;
- MADR 4.0's full template: the minimal one's required sections fit the
  migrated entries better, with Consequences and More Information added
  only when an entry has text for them;
- the status and date in MADR 4.0's YAML front matter: links there can't
  be clicked on GitHub, so they go in a short list under the title, MADR
  2's place for them.

## Decision Outcome

**Decision:** each decision is one record in `docs/decisions/`, in the
MADR 4.0 format, and `docs/DECISIONS.md` is their index.

- **File name:** `NNNN-slug.md`: the next free number, four digits,
  counting archived records, and still free on `main` when the change
  merges (another branch that took it first means renumbering); and a
  slug made from the whole title by one rule: lower case, backticks
  dropped, each run of characters other than a–z and 0–9 turned into one
  hyphen, and no hyphen at either end.
- **Layout:** the title as the H1. Under it a short list: `**Status:**`
  (`Accepted`, or `Superseded by` and a link for an archived record),
  `**Date:**`, then the status links. Then MADR 4.0's required sections,
  Context and Problem Statement, Considered Options and Decision Outcome,
  with "Not recorded." in one that has nothing to say; then, only when
  there is text for them, Consequences under Decision Outcome and More
  Information. No YAML front matter. Each section's text starts with the
  label the old log used: `**Why:**` in Context and Problem Statement,
  `**Rejected:**` in Considered Options, `**Decision:**` in Decision
  Outcome, `**Known limits:**` in Consequences, `**Note:**` or `**Open:**`
  in More Information.
- **A record is never edited after acceptance,** except its status list,
  and the path of a link when the record it points to moves to the archive.
- **A change is a new record** that names the part it supersedes. The new
  record gets a `Supersedes part of` line and the old one a
  `Partly superseded by` line, each with a link to the other and the same
  short description of the part. A record that only adds to an older one,
  without changing anything it says, gives neither line.
- **The archive:** a record moves to `docs/decisions/archive/` only when
  every part of it is superseded. Its status becomes `Superseded by` with a
  link and a short description, every link to it, wherever it is, and its
  own relative links are updated, and its line moves from the index to the
  archive list. Its `Partly superseded by` lines stay, and `Superseded by`
  links the record that replaced its last part that held. The record that
  replaces a part, the last one included, has a `Supersedes part of` line,
  or `Supersedes` when it replaces the whole record at once. A partly
  superseded record stays in the index.
- **References are links** with the record's title and, where they name a
  part, a short description, never a bare number. This covers the status
  lines, the Supersedes lines, the index and the archive list, and a
  record written from now on links what it cites. Text outside
  `docs/decisions/` may keep citing a decision by its title, which the
  index or the archive list finds.
- **The Date** is the day the decision was made; a status change doesn't
  change it.
- **The index** lists every record that is not archived, grouped by topic,
  one line each: a link, and its rule in one sentence. A partly superseded
  record's line states only the part that still holds, says which part
  changed and links the record that changed it. The index is kept by hand, and the review gate checks that it lists
  every record.
- **What the workflow commands load:** the index always; a record only
  when the work touches what it governs; the archive only when the work is
  about a decision's history.

### Consequences

**Known limits:** the index is kept by hand with no test, so a record
missing from it is caught only in review. File names are long, since the
slug keeps the whole title. Citations inside the migrated records stay as
titles, as they were written, and words that pointed within the old single
file ("above", "here", a rule "recorded on" another entry) still do: follow
the title through the index, and that record's status lines. In a migrated
record, "Not recorded." under
Considered Options means the entry had no Rejected paragraph; its Decision
or Why may still name an option it turned down.

## More Information

**Note:** the practice this follows:

- [AWS — ADR process](https://docs.aws.amazon.com/prescriptive-guidance/latest/architectural-decision-records/adr-process.html)
- [Microsoft — Architecture decision record](https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record)
- [Martin Fowler — Architecture Decision Record](https://www.martinfowler.com/bliki/ArchitectureDecisionRecord.html)
- [GDS Way — Architecture decisions](https://gds-way.digital.cabinet-office.gov.uk/standards/architecture-decisions.html)
- [MADR](https://adr.github.io/madr)
- [Mozilla add-ons — Use the MADR format](https://mozilla.github.io/addons/adr/0002-use-madr-format.html)
- [Anthropic — context engineering for Claude 5 generation models](https://claude.com/blog/the-new-rules-of-context-engineering-for-claude-5-generation-models):
  progressive disclosure, load a small map and open details on demand
