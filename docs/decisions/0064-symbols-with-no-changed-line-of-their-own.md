# Symbols with no changed line of their own

- **Status:** Accepted
- **Date:** 2026-12-19 (DT-013).
- Supersedes part of [0037 Symbol mapping: what is a symbol, and the naming rule](0037-symbol-mapping-what-is-a-symbol-and-the-naming-rule.md): the known limits on a line shared by several symbols and on a keyword change above several declarators
- Supersedes part of [0063 Blank lines go with the code they touch](0063-blank-lines-go-with-the-code-they-touch.md): the known limit on a symbol whose only changed lines were blank

## Context and Problem Statement

**Why:** a function commented out was shown only as an unnamed
`outside-declarations` line, its callers had no link to it, and a method
that changed class could show as `formatting-only`. On 120 merged PRs from
three repositories the rules add 7 changes in 2 PRs: 6 declarations on
shared lines, and a method of a renamed class whose body merged two old
methods. Without the renamed-container rule they add 59.

## Considered Options

**Rejected:** a step that shows the symbol's unchanged code as a hunk (a
larger output, and nothing to show for declarations that share a line); a
separate list outside the stories (it loses the links to callers); pointing
at the edit that caused it (the cause can't always be known, so it would be
a guess); a reason field (empty `hunks` has one cause).

## Decision Outcome

**Decision:** a symbol that differs between base and head but owns no changed
line is named too. Line ownership and slicing stay as they are, so every
changed line is still in exactly one place; after a file's hunks are sliced,
`lineless-symbols` compares the file's symbols on both sides and
`mapHunksToSymbols` adds each one that differs and got no slice, with
`hunks: []` and the new `SymbolChange.line`.

- **Which symbols.** In base or head only: `removed` or `added`. On both
  sides: `signature-changed` when the printed signature differs, else
  `modified` when its own code differs. Own code is the tokens inside the
  declaration itself: no comments, no nested symbols, and not a declarator's
  shared keyword, comma or semicolon. A new sibling beside a declarator, or
  a file header that attaches to the first function once the import between
  them goes, therefore changes nothing.
- **What this finds.** Code commented out or back in with `/*` and `*/` on
  lines of their own; code that parses differently after an unbalanced
  backtick or brace; a later declarator whose shared keyword or modifier
  changed; one overload or accessor of several commented out; a method that
  changes class because only the lines between the classes moved.
- **Shared lines** (user decision, 2026-12-19). A symbol on a line that
  `<module>` or a one-line class owns is named when it changed. The line
  stays under its owner. A call on a line that `<module>` owns then has two
  edges, one from `<module>` and one from the declaration.
- **`<module>`** counts here only for its loose statements. When it exists
  through shared lines alone, commenting one out lists the declarations on
  it and not `<module>`.
- **Renamed containers** (user decision, 2026-12-19). The untouched members
  of a renamed class or namespace are left out, and so are functions wrapped
  in a new namespace: the container is listed, and repeating every member as
  `removed` and `added` would bury it. A removed and an added symbol are the
  same untouched member when both hold:
  - they sit in the same place: neither owns a changed line, each span starts
    and ends on the same unchanged lines, counted among the file's unchanged
    lines, at the same columns, and the kind and signature are equal. A
    changed line inside a nested symbol doesn't count, so editing one method
    of a class in a renamed namespace lists the method and not the class;
  - the container was renamed: the removed one's class or namespace is not
    in head, and the added one's is not in base. A class and a namespace of
    the same name are two containers. The file's top level counts as meeting
    this.

  The count of unchanged lines is the same on both sides for the same line,
  so nothing is matched by likeness. Members that move between two
  containers that both still exist, or when two merge or one splits, are
  listed.

- **Location.** `line` is the 1-based line of the first declaration, counted
  as git counts lines, on head, or on base for `removed`, as on
  `ContextSymbol`. It is present exactly when `hunks` is empty. `<module>`
  has no declaration, so it is its first loose statement on that side, not
  the statement that was commented out, or its first shared line when it has
  none. The graph still places `<module>` at line 1.
- **Text output.** Such a step reads
  `<name> (<kind>, <change>) <file>:<line>, no changed line of its own`, with
  ` in the old code` after the line, and the old path, for `removed`. The
  note does not say that no line changed: on a shared line one did, but
  another symbol owns it.
- **Formatting-only** (user decisions, 2026-12-19). A symbol whose signature
  changed is never `formatting-only`: `b = 2;` re-indented while
  `let a = 1,` above it becomes `var a = 1,` is `signature-changed`. Nor is
  a class or `<module>` that owns a changed line and gained or lost a symbol
  inside it: when the lines between two classes move and a method changes
  class, both classes are `modified` and show those lines. Only the owner of
  the line is checked, so a method that is only re-indented stays
  `formatting-only` when its class gains another. A class whose own lines are
  only re-indented while it gains a method is `modified`.
- **Skipped files.** A file that is in the program on one side only gets no
  such changes, since every symbol in it would be listed; its symbols with
  changed lines are reported as before. A pure rename is not compared.
- **Cost.** Signatures are compared for every symbol without a slice. Own
  code is compared only when the declaration's text differs, because
  collecting it for every symbol is quadratic in a file's symbols.
- `SCHEMA_VERSION` goes to 0.12.0: `hunks` may be empty.

### Consequences

**Known limits:** a symbol whose text and signature are equal counts as
unchanged even when the code around it makes it parse differently (a file
that becomes a module, where `await` at the top level changes meaning). A
keyword change above a later destructured declarator (`let a = 1,` then
`{ b } = source;` becoming `const`) is listed under `a` only: `{ b }` belongs
to `<module>`, which has no signature. A step does not say which edit caused
it. A renamed class is still `removed`
and `added`, and so is a member of it whose own line changed.
