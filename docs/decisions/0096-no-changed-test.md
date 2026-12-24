# No changed test

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-034).
- Supersedes part of [0054 Mechanical and test buckets](0054-mechanical-and-test-buckets.md): what a changed test is attached to through a namespace, a file under one name, `export =`, `module.exports =` or a default export
- Supersedes part of [0086 Review facts: what each one means](0086-review-facts-what-each-one-means.md): there are five kinds of fact, and `findFacts` also reads what the changed tests import

## Context and Problem Statement

**Why:** a reviewer wants to spot code that may need a test (R11 of the
[DS-001 design](../designs/DS-001-web-ui-for-understanding-a-change.md)).
DiffThread doesn't run tests, so it can't say what they cover. It can say
whether a test in the same change imports the code. `Walkthrough.testChanges`
is not enough for that: it follows import declarations only, drops what it
can't follow, and also lists deleted tests.

## Considered Options

**Rejected:**

- working it out in the page from `testChanges`: the page would call code
  untested that a test loads with `import()`, or behind an import that
  couldn't be followed;
- giving the fact to the rest of the code when an import is lost: the lost
  import can be of any changed code, so each of those marks could be wrong;
- counting only the symbols a test names in its body: a class or a
  component is often tested through a helper that gets the whole module;
- making `testChanges` follow every way: it ties a test to code by name in
  the text output, and a file that is only run or loaded says little about
  which code the test is for;
- leaving out code that isn't exported: it is true that no test imports it,
  and whether something is exported is not in the Walkthrough.

## Decision Outcome

**Decision:** `no-changed-test` is on each changed symbol that no test file
of the new code that is part of the change imports, by itself or as part of
something it is written inside: importing a class counts for its members.
Schema 0.17.0.

- **Never on** a removed symbol, a template, a stylesheet or a file's loose
  code (`<module>`): no test can import those by name.
- **What counts as importing:** import declarations, types included;
  `import x = require()`; `import()`, `require()`, `requireActual()` and
  `importActual()` anywhere in the file, in a mock's arguments too; import
  types; `export … from`; and `import './file'`, the usual way to load a web
  component. Without names, everything the file exports counts.
- **What a name stands for** is followed through re-exports. A namespace
  counts for all in it, and a file under one name (`export * as`) for all it
  exports. Each step that has code of its own counts too, such as
  `export default slice.reducer`. The compiler gives no module for a
  JavaScript file with `module.exports =`, so its exports are read from what
  it found in the file.
- **What an exported value holds** counts as well: the code an object names
  (`{ total, tax: other }`, objects inside it included) and the files that it
  loads with `require()`, whether it is exported with `export =`,
  `module.exports =`, `export default` or a name. So does the JavaScript
  beside a hand-written `.d.ts`.
- **Through a file that holds no reviewed code itself,** such as a test
  helper outside the tsconfig or a barrel in `__tests__`: what it exports
  from elsewhere counts. It is read by its text alone, without types. For a
  file that is no ES module, everything it loads with `require()` counts.
- **All or nothing.** `Walkthrough.unresolvedTestImports` lists each import
  of those tests that can't be followed to its end: the file isn't there,
  the path is worked out while running, or a re-export on the way is
  broken. While it has an entry, the fact is given to nothing, and the page
  says so and why.
- **An import that finds nothing is not lost when it can't hold reviewed
  code:** a stylesheet; one of Node's own modules, by a fixed list of names;
  a file of another kind (JSON, an image) that the repository has under
  exactly that name; and a module that a `.d.ts` file declares. A pattern
  with `*` counts only when it names a kind of file (`*.svg`, `raw:*`): `*`
  or `@app/*` says nothing of what is behind it.
- **The same on every machine.** Whether a file is there is decided by the
  names in its folder, letter by letter, as for a component's template: macOS
  and Windows would also find `Data.json` for `data.json`. A path that leaves
  the repository is always lost.
- **Files that pass each other on in a circle** are followed once. A name
  that only leads round in the circle is lost; a whole file is not.
- **On the page** it is not a warning. It says what it doesn't mean: older
  tests may still cover the code, and so may a test that gets to it through
  other code. A compact card doesn't show it, as with wide use: it shows
  warnings only. "Show only" picks those cards out too.
- **`testChanges`** follows the same names, without what an exported object
  holds: a test is also attached through a namespace, a file under one name,
  and the value of `export =`, `module.exports =` or
  `export default slice.reducer`, and to the JavaScript beside a
  hand-written `.d.ts`.

### Consequences

**Known limits:**

- On a repository whose packages import each other by name, a changed test
  nearly always has an import that doesn't resolve, as DiffThread doesn't
  follow a package link out of `node_modules` to source. The fact is then
  given to nothing. On five real changes of this repository that was so each
  time.
- The same change gives another answer where a package that a changed test
  imports is not installed: the import is lost there, and the page says so.
- Code that isn't exported mostly has the fact when it is given. In those
  five changes that would have been most of the marks.
- Test files are known by their name
  ([0054 Mechanical and test buckets](0054-mechanical-and-test-buckets.md)).
  What `tests/cart.ts` imports is not looked at, and files in `__mocks__`
  count as tests.
- A test that is only renamed has no changed line, so it doesn't count.
- A test counts for all that a file exports when it passes some of its names
  on (`export { add } from './cart'`). That can leave a mark out, and never
  gives a wrong one.
- Not followed and not reported, so code can have the fact though a test
  loads it: the original that `vi.mock` hands to its factory without a type,
  `jest.requireMock`, `proxyquire`, `rewire`, `createRequire`,
  `module.require`, `import.meta.glob`, imports in JSDoc, and
  `Object.assign(module.exports, …)`.
- Code reached through something else is not imported: a class used through
  an exported instance or wrapped in a call (`export default memo(Cart)`),
  or a method inherited from a changed base class.
- A module that the repository's own `.d.ts` files declare has no file to
  look in, so importing it counts for nothing.
