# Symbol mapping: what is a symbol, and the naming rule

- **Status:** Accepted
- **Date:** 2026-12-06 (DT-003b).
- Partly superseded by [0040 Angular templates and styles: linked resources](0040-angular-templates-and-styles-linked-resources.md): template and style files a component links are no longer `not-in-project`
- Partly superseded by [0063 Blank lines go with the code they touch](0063-blank-lines-go-with-the-code-they-touch.md): a changed blank line no longer starts a slice of its own
- Partly superseded by [0064 Symbols with no changed line of their own](0064-symbols-with-no-changed-line-of-their-own.md): the known limits on a line shared by several symbols and on a keyword change above several declarators

## Context and Problem Statement

**Why:** on real PRs (DT-002, B1) a lot of logic lives in callbacks and
module-level wiring; sending it to the mechanical bucket would mislabel
logic, and a per-statement synthetic name would move with the lines (a
floating heuristic). Slicing keeps "every hunk in exactly one place" true
without duplicating a hunk across symbols.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `mapHunksToSymbols` gives every changed line exactly one
owner, purely from each side's parsed source (no type checker). This
finalises the M1 epic's proposed default "Anonymous callbacks".

- **Symbols** are every module-level declaration, exported or not
  (function, class, interface, type alias, enum, variable), namespace
  members, and class members (methods, the constructor, a get/set pair as
  one symbol, and properties, kind `property`). Locals inside function
  bodies, nested functions, class expressions, object-literal members and
  interface, type-literal and enum members are never symbols.
- **Names** (`SymbolId.qualifiedName`): the declared name, qualified by
  enclosing namespaces and class (`A.B.f`, `'module-name'.f`, `global.f`,
  `Class.member`, and `Class.static.member` for a static member so it never
  merges with an instance member of the same name). `default` for an unnamed default export or
  `export default <expression>`; `export=` for `export = <expression>`;
  `constructor`; private names keep their
  `#`; computed names are `[expression]` as written. Declarations sharing a
  name in one file (overloads, an accessor pair, `class Foo` +
  `interface Foo`) are one symbol with one span per declaration; its kind
  is its first declaration's.
- **Variables:** a declarator with an identifier name is a symbol, kind
  `function` when its initializer is directly an arrow function or
  function expression, otherwise `variable` (a wrapper call such as
  `wrap(async () => …)` stays `variable`: the declaration form decides,
  never a guess at what a call returns). The same rule gives the kind of
  `default` and `export=` for an exported expression. A single declarator spans its
  whole statement, JSDoc included.
- **Spans** run from a declaration's JSDoc and decorators to its last
  token, extended over a comment that ends its last line
  (`const TIMEOUT_MS = 5000; // 5s`) or starts its first
  (`/* istanbul ignore next */ export function f() {`), so the line goes
  to the symbol and an edit to that comment is a real change. A
  declarator other than the last also takes its comma. Other comments
  outside a declaration are not part of it.
- **Loose top-level logic** (`router.get(...)`, `bootstrapApplication(...)`,
  destructuring declarations, namespace braces) belongs to one `<module>`
  symbol per file, kind `module`, with an empty signature. It exists on a
  side only when that file has loose statements or a top-level line shared
  by two symbols (see Line ownership), so a file's first top-level call is
  `<module>` `added`. Imports, re-exports
  (`export { … } from`, `export *`, `export default name`, `export = name`),
  triple-slash directives and stray top-level comments and blank lines are
  `outside-declarations`; files outside the program (including `.json`
  program files) are `not-in-project`. A diff path matches a program file
  by exact case, so a file the program reached only through a wrongly
  cased import is `not-in-project` on every platform, not only where the
  file system is case-sensitive. Both are returned as unattributed
  hunks with that reason, never dropped.
- **Line ownership:** a removed line is looked up in base, an added line in
  head, with lines counted as git counts them (split on `\n` only, never
  TypeScript's line map, which also breaks at a lone `\r`, U+2028 and
  U+2029). Its owner is the smallest symbol whose span holds all of the
  line's text; a line that only partly overlaps symbols (two top-level
  declarations on one line, `export const A = 1, B = 2;`) goes to
  `<module>`, which takes that line as one of its spans.
- **Slicing:** a hunk whose changed lines have several owners is split into
  one slice per run of lines with the same owner, so each changed line
  lands in exactly one place. Context between two owners goes to the one
  whose span contains it (head side first), or to neither; leading and
  trailing context stay with the first and last slice. A hunk with one
  owner is kept exactly as the diff gave it.
- **Identity** is the head-side path (base-side for a deleted file) plus
  the name, so a renamed file's symbol stays one symbol and records
  `oldFilePath`. Only in head → `added`, only in base → `removed`; present
  on both sides → `modified` or `signature-changed`, even when only one side
  has changed lines in it.

### Consequences

**Known limits:** a symbol rename (`foo` → `bar`) is `removed` + `added`. A
file that is a project file on one side only (moved across the tsconfig's
`include`) gives `added` or `removed` symbols although its text exists on
the other side. A changed line shared by several top-level symbols is
reported under `<module>`, not under each of them. A keyword change in a
statement with several declarators (`let a = 1,` then `b = 2;` becoming
`var`) is reported under the first declarator only, as `signature-changed`:
the later ones own no changed line.
