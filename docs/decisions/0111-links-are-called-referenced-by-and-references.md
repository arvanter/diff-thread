# Links are called "referenced by" and "references"

- **Status:** Accepted
- **Date:** 2026-12-30 (DT-067).
- Supersedes part of [0100 The design system](0100-the-design-system.md): the words for the two directions on a line are "referenced by" and "references"
- Supersedes part of [0057 Text output](0057-text-output.md): a reference is printed as `references`, and a type usage as `references type`

## Context and Problem Statement

**Why:** the page said "4 use it" and "it uses 1" on a line, "used by" on a
card and in the code panel, and the text output said `uses`. Who reads "it"
has to work out first what "it" is. Jj, 2026-12-28: "I think we need to rename
the "uses it" and "used by" we should use the term "referenced by" or
"references"".

## Considered Options

**Rejected:**

- the old words, which are shorter: on a line between two files there is
  room for them without any change.

## Decision Outcome

**Decision:** a link is named after what the pick does. "Referenced by 4" means
that four pieces of code reference it, and "references 1" that it references
one. The page, the text output of `diffthread analyze` and its progress lines
all use these words. The Walkthrough JSON doesn't change.

**These stay:** "calls it", the warning "Widely used", which is a name and not
a direction, and sentences that aren't about a link.

### Consequences

**Known limits:**

- The words are almost twice as wide. What that costs on the map is in
  [0114 Columns stand further apart for the words on a line](0114-columns-stand-further-apart-for-the-words-on-a-line.md).
- A script that reads the text output has to look for the new words. The JSON
  is the output for scripts.
