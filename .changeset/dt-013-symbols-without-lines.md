---
'@diffthread/core': minor
'diffthread': minor
---

A symbol that changed without a changed line of its own is now named, so a commented-out function no longer hides behind an unnamed leftover line. The Walkthrough schema goes to 0.12.0 (breaking for JSON consumers).

- Reported by name: code commented out or back in, code that parses differently after an unbalanced backtick or brace, a later declarator whose shared `let` or `const` changed, a declaration on a line another symbol owns, and a method that changes class because only the lines around it moved.
- Such a `SymbolChange` has empty `hunks` and a new `line`: where the symbol is declared. `hunks` was never empty before. The text output shows that line, followed by `no changed line of its own`.
- The untouched members of a renamed class or namespace, and functions wrapped in a new namespace, are left out.
- A symbol whose signature changed is never set aside as `formatting-only`, and neither is a class or namespace whose changed lines moved a member in or out.
