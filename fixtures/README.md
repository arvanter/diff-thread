# Fixtures

Each directory here is a small "PR" used to test the analysis pipeline: a
`base/` snapshot (before) and a `head/` snapshot (after), covering one
scenario the pipeline needs to get right.

| Fixture | Scenario |
|---|---|
| `simple-call-chain` | `a` calls `b` calls `c` — basic story ordering |
| `changed-interface` | A type used in several places changes shape |
| `shared-helper` | Two changed entry points, `handleOrder` and `handleRefund`, call the changed helper `calculateTotal` — "show once, reference elsewhere" |
| `cycle` | Mutual recursion: `renderNode` and `renderChildren` in one file (`src/render.ts`, `renderNode` declared first) call each other and both change — story ordering must terminate, not loop, and starts at the one declared first; one `circular-dependency` fact, closing at `renderNode` |
| `dependency-injection` | A call that can't be resolved statically — must produce an unresolved edge, never a guess, and the fact `gap` on the symbol it starts in |
| `mechanical-only` | Mechanical changes only, zero stories: `src/greet.ts` is only re-indented and re-wrapped (whitespace and line breaks, no token changes, `formatting-only`); `package-lock.json` (`lockfile`); `tsconfig.json`, `package.json` and `.prettierrc` (`config`); `src/api.generated.ts` changes a function inside the program and `Models/Order.Designer.cs` a C# field (`generated`); `README.md`, the binary `logo.png`, `src/assets/i18n/en.json`, `index.html` and `scripts/tool.ts`, which the tsconfig does not include (`not-in-project`); `src/index.ts` changes only an import, and `src/empty.ts` is added empty (`outside-declarations`) |
| `test-attachment` | Changed test files linked to the code they import, with `src/` in the tsconfig and `test/` outside it: `src/cart.ts` changes `total` and `Cart.add`, re-exported by `src/index.ts` and called by the unchanged `src/checkout.ts`; `src/cart.test.ts` imports `{ total, Cart }`, `test/barrel.spec.ts` imports `total` through the barrel, `test/namespace.spec.ts` uses `import * as cart`, `test/alias.spec.ts` imports `total as sum`, `test/dynamic.spec.ts` only uses `require()` and `import()` (not followed); `src/format.test.ts` imports only the unchanged `format`; `src/legacy.ts` and `src/legacy.test.ts` are deleted; `src/moved.test.ts` is purely renamed to `src/renamed.test.ts`; the unchanged `src/helper.spec.ts` calls `total` and must not appear as a caller |
| `file-lifecycle` | An added file (at a path containing ` b/`), a deleted file, a pure rename and a rename with an edit — none may go missing from the diff |
| `package-import` | Loading with packages from the user's checkout: a tsconfig `extends` array ending in an installed package's config, `baseUrl` and `paths`, a `types` package, an installed package, a dual ESM/CommonJS package imported from both formats under `nodenext`, a workspace package linked to source outside `node_modules`, a `paths` alias with no target, and ambient modules (`virtual-mod`, `*.html`) that are not gaps. `tsconfig.no-extends.json` loads the same sources without a package `extends`, `tsconfig.alias-only.json` loads only an unresolved alias, `tsconfig.helpers.json` turns on `importHelpers` with no `tslib` installed, `tsconfig.paths-to-packages.json` adds a `paths` pattern that points into `node_modules`, `tsconfig.catch-all.json` adds a `declare module '*'` file, and `src/optional.ts` calls `require` on a package that does not exist, which TypeScript does not treat as an import in a `.ts` file. `src/wrapped.ts` imports the installed `wraps-shared`, whose types import the linked `@acme/shared`, `tsconfig.preserve-symlinks.json` turns on `preserveSymlinks`, and `tsconfig.wrong-case.json` loads `case/index.ts`, which imports `src/util/helper.ts` as `Helper`. `tsconfig.bundler.json` loads `src` and `bundler/` under `"module": "esnext"` and `"moduleResolution": "bundler"`: `bundler/augmented.ts` imports the installed `augments-dual` (no `"type"`), whose `.d.ts` references and augments `dual-lib`, and `bundler/typed.ts` imports the installed `cjs-typed` (`"type": "commonjs"`), which re-exports `dual-lib`; `tsc` 5.9 resolves `dual-lib` to its import types (`index.d.mts`) from `augments-dual` and to its require types (`index.d.cts`) from `cjs-typed`. The installed `refs-cjs` (`"type": "commonjs"`) has a `/// <reference types="dual-lib" />`, which resolves to the require types; its `nested/index.d.ts` has no `package.json` of its own and inherits the `"type"`, and its `override.d.ts` picks the import types with a `resolution-mode` attribute. The installed `lenient-cjs` declares `"type": "commonjs"` in a `package.json` with a comment and a trailing comma. `cjs/legacy.cts` imports `dual-lib` and `cjs/later.cts` calls `import('dual-lib')`: both get the require types under `"module": "esnext"`, and the `import()` gets the import types under `"module": "preserve"`. Has an `installed/` overlay |
| `project-flag` | Choosing the tsconfig with `--project`: no root `tsconfig.json`, `apps/web/tsconfig.app.json` in both sides, `apps/admin/tsconfig.json` only in head, a references-only solution config, a config that matches no files (`tsconfig.empty.json`) one with an invalid option (`tsconfig.broken.json`), one extending a file above the repository (`tsconfig.outside.json`) and one using options added after TypeScript 5.5 (`tsconfig.modern.json`: `"module": "node20"`, `"target": "es2024"`, no `extends`) |
| `anonymous-callback` | Logic inside anonymous callbacks attributes to the nearest named declaration: an RxJS-style `pipe(map(…))` inside the method `UserService.activeCount`, an Angular-style property `UserService.users$ = …pipe(map(…))`, and `export const handler = wrap(async (event) => …)`. Local stand-ins (`rx.ts`, `store.ts`, `wrap.ts`) replace the real packages |
| `module-wiring` | An Express-style `routes.ts` whose `router.get('/users', (request, response) => …)` handler body changes at top level (the file's `<module>` symbol), in the same hunk as a changed import (outside declarations) |
| `formatting-only` | `sum` is only re-indented and re-wrapped; `average` has a real change in the same hunk |
| `union-order` | `pick` has no return annotation; its body changes from a conditional expression to an early return, which keeps the inferred type but flips the order in which the checker prints its union |
| `symbol-shapes` | Symbol naming and slicing edge cases: one hunk spanning the end of `first` and the start of `second` (`slicing.ts`); an overload added (`overloads.ts`); a class with a changed constructor, an added property and a changed setter of a get/set pair (`temperature.ts`); a destructuring declaration, a non-exported helper and an `export default` of an object expression (`default-export.ts`); `export const A = 1, B = 2;` with only `B` changed and a JSDoc edit on an exported `const` (`constants.ts`); an interface member added, a one-line class gaining `extends`, and a function removed while another is added (`shapes.ts`) |
| `angular-component` | Angular templates and styles linked through `@Component` (`experimentalDecorators`): `user-card` changes its template and own `.css` and adds `save`; `shared/table.css` is in the `styleUrls` of `user-card` and of `orders` (namespace import `ng.Component`) and changes; `profile` (aliased `Component as NgComponent`, singular `styleUrl`) renames and edits its template and updates `templateUrl`; `added` is a new component with a new template; `legacy`'s `templateUrl` is a concatenation and its template changes; `broken` gains `styleUrls: ['./missing.css']`; `moved` is a renamed file whose unchanged `templateUrl` is a constant; `widget` uses a `Component` from `@acme/widgets` and its `styleUrl` file changes; `inline` edits an inline `template:`; `src/assets/i18n/en.json` and `src/index.html` change. Has an `installed/` overlay with fake `@angular/core` and `@acme/widgets` |
| `dynamic-access` | `dispatch` calls `handlers[name]()` with a non-literal key (an unresolved `dynamic-property-access` edge, so `dispatch` has the fact `gap`) and `saveNow` calls `handlers['save']()` with a literal key, which resolves to the object-literal member and so to `handlers` |
| `broken-import` | `report` gains calls through broken imports (four gaps, so it has the fact `gap` once): `describeMissing` and the type `MissingShape` from `./missing`, which does not exist; `fromGone` from the installed `relay-pkg`, which re-exports it by name (`export { fromGone } from 'gone-pkg'`) from a package that is not installed; and `starred`, which `relay-pkg` only re-exports through `export * from 'gone-star'`. It also calls the installed `relayed`, `plain` from the installed `untyped-pkg` (a `.js` file with no types), and lib methods (`map`, `trim`, `join`), which give no edge. Has an `installed/` overlay |
| `moved-target` | The removed `legacy` calls `helper`, whose file is renamed (`old-helper.ts` → `helper.ts`), and `gone`, whose file is deleted: walked on base, its edges point at `src/helper.ts` and `src/gone.ts` |
| `moved-caller` | The removed `legacy` (in `src/legacy.ts`, which keeps `other`) has an unchanged caller `run` whose file is renamed (`old-caller.ts` → `caller.ts`), where only the import changes: from `./legacy` to the new `src/modern.ts`, which adds a `legacy` of its own. `run` is found as a caller in base and in head, and listed once under its head path and line |
| `chain-through-unchanged` | Changed `a` calls unchanged `b`, which calls changed `c`: the edges through `b` join the two changes |
| `signature-change` | `price` and the type `Money` change signature; `log`, `start` and `quote` change body only. Unchanged callers of `price` within two hops (`checkout`, then `submit` and `audit`) and the type user `describe` are affected; `round` (a callee), `format` (a callee of `checkout`), `printAll` (reached from `start`) and `viaQuote` (behind the changed `quote`) are not |
| `property-reads` | Code that only reads a member links to it: in `Service`, the property `limit` changes its type and the getter `size` its body; the enum `Color` changes. `guard` (unchanged) reads `limit` and `enter` calls `guard`, so both are affected; `report` (unchanged) destructures `size`; `paint` (changed) and `legend` (unchanged) read `Color`; `lookup` (changed) reads `service[key]`, an unresolved `dynamic-property-access` reference |
| `angular-templates` | Template bindings become edges: `orders` changes its template to call `select` and `save`, write `open`, read `orders`, call `refresh` inherited from `BaseList`, and use the pipe `currency` and the element `app-row`; `shared/summary.html`, linked by `SummaryA` and `SummaryB`, gains a call to `close`, which only `SummaryA` has; `badge` changes its inline `template:` to call `toggle` and use the pipe `uppercase`; `profile`'s template is unchanged and only `Profile.save` changes; `legacy`'s class file is renamed (`old-legacy.component.ts` → `legacy.component.ts`), switches to an inline template and its template file is deleted. Has an `installed/` overlay with a fake `@angular/core` and a decoy `@angular/compiler` that throws if loaded |
| `blank-lines` | Changed blank lines go with the code they touch: `Middle` gains `second` and `third` between its methods, and the new class `Added` has blank lines between its methods (`middle.ts`, `added.ts`); `Shrinking` loses its last two methods, so the removed lines start with a blank one, and the whole class `Gone` is removed below `kept` (`shrinking.ts`, `removed.ts`); `middle` and `end` are added after `start`, so the added lines start with a blank one (`functions.ts`); `Settings` gains a blank line between its unchanged fields `beta` and `delta` while `alpha` and `omega` change (`fields.ts`); `lonely` gains only a blank line (`only-blank.ts`); `goes`, the last function of `replaced.ts`, is replaced by a blank line, with no unchanged code after it |
| `no-changed-line` | Symbols that change although none of their own lines do: `checkEmail` is commented out and `checkPhone` commented back in, with `/*` and `*/` on lines of their own, and the changed `register` switches from one to the other (`checks.ts`, `register.ts`); `let` becomes `const` above the second declarator `timeoutMs`, which the unchanged `connect` reads (`limits.ts`, `client.ts`); `oldReport` is wrapped in a template literal (`report.ts`); the class `Store` becomes `Cache`, where the edited `clear` is listed and the untouched `values`, `read` and `write` are not (`store.ts`); `flush` moves from `Writer` to `Reader` because only the lines between the two classes move (`streams.ts`); one of two loose calls is commented out (`wiring.ts`) |
| `hostile-text` | Names, paths and strings that hold HTML, for a page that must show them as text: the quoted methods of `Message` hold `<img …>`, `</script>` and an attribute's end, file names hold `&lt;` and quotes (Windows allows no `<`). It has every kind of fact: a changed method with two unchanged callers and three users, two methods that call each other, a computed member access and an import that does not resolve next to one that does (`installed/`); set aside are a test, an import, a rename, a config file and a Markdown file |
| `inherited-constructor` | Classes that run a constructor they inherit (`errors.ts`): `AppError`'s constructor gains a parameter; `NotFound` and `MissingUser` (one and two levels down, no constructor of their own) are created by the unchanged `findUser` and `loadProfile` (`users.ts`); `Validation` declares its own constructor, and `EmailFormat` below it is created by the unchanged `checkEmail`; the added `Conflict` is thrown by the changed `save` (`save.ts`), so its story runs `save` → `Conflict` → `AppError.constructor`; the added `LegacyError` extends an `any`-typed base, an unresolved edge (`legacy.ts`) |
| `react-components` | React function components linked through JSX, under `"jsx": "react-jsx"`: the changed `Card` (`card.tsx`) is rendered by the unchanged `Page` as `<Card title="Summary" />` and as `<Card>…</Card>`, three uses with the closing tag; the changed `Layout` renders the unchanged arrow component `Panel` on a line that does not change; the HTML tags (`<div>`, `<section>`, `<h2>`, `<aside>`) give no edge. Has an `installed/` overlay with a fake `react`: `jsx-runtime.d.ts`, which TypeScript imports by itself, and a `ReactNode` type |
| `react-state` | Calls to the setter of React's `useState`, which is a package's function and no gap (`followed.tsx`): the changed `Toggle` calls it in a handler, and added components do so with `useState` under another name, as `React.useState` from a default and from a namespace import, with only the setter taken out, in an effect and an inner function, under a name that doesn't start with `set`, and with the repo's own `addOne`. What else is called through a local variable stays a gap (`not-followed.tsx`), one component each: a function that the state holds, the setter that the repo's own hook `useStored` gives back (`own-hooks.ts`), `dispatch`, what `useCallback` gives back, a function taken out of a ref and out of a `Map`, a setter in a `let`, and the `useState` of the installed `other-state` and of the repo itself (`own-state.tsx`); `Both` calls a setter and a prop, and only the prop is a gap. Has an `installed/` overlay with a fake `@types/react` and an `other-state` |
| `callers-not-updated` | A changed signature and who was updated for it: `getPrice` gains a parameter, and its five callers in the regenerated `api.generated.ts` fill the caller cap, so the one caller nobody updated, `checkout`, is only counted; `countStock` changes too, but its only callers are in that generated file and in the changed `vite.config.ts`; `applyDiscount`'s caller `cartTotal` changes with it. Only `getPrice` has the fact `callers-not-updated` |
| `circular-dependency` | Circles of calls: the changed `orders` calls the unchanged `stock`, which calls `orders` back; the changed `planTrip` reaches `bookHotel` through `byCar` or `byTrain`, and `bookHotel` calls `planTrip` (one closing link and two paths of the same length: the one through `byTrain`, which is declared first, is given). Not listed: `Folder` and `Document`, which name each other only as types; the unchanged `ping` and `pong`; and `countdown`, whose only circle is itself |
| `widely-used` | How many symbols use a changed one: `formatMoney` has seven users, two past the caller cap and one that names it only in a `typeof` type; the interface `Money` has three, all as a type, and since none of them changed it also has the fact `callers-not-updated`; `pad` has two, so it is not listed, and neither is the unchanged `currency`, however many use it |
| `changed-tests` | Which changed code no changed test imports: `test/shop.test.ts` changes and imports `price` and the class `Basket` through the barrel `src/index.ts`, so `Basket.add` counts too; the added `test/loaded.test.ts` loads `src/later.ts` with `import()` and `src/required.ts` with `require()`. `no-changed-test` is on `round`, which only `price` calls, on `label`, which only the unchanged `test/label.test.ts` imports, and on `tax`, which only the deleted `test/tax.test.ts` imported; not on the removed `old`, nor on the loose code of `src/start.ts` |
| `lost-test-import` | A changed test whose import leads nowhere: `count` changes and no test imports it, but `test/order.test.ts` imports `../src/order`, which does not exist, and the added `test/locale.test.ts` loads a path that is worked out while running. Both are in `unresolvedTestImports`, and nothing has the fact `no-changed-test` |
| `left-out` | Changed files whose content the review package leaves out, each with its reason: `src/prices.ts` (`rounded` changes) and its test `src/prices.test.ts` are saved as Latin-1, so they are not UTF-8 (`£`, `à`, `é`), and the config file `.prettierrc` is saved as UTF-16, which git takes for binary. The Walkthrough still lists all three, and `rounded` still has its lines |
| `letter-case` | File names that change only in the case of their letters, which macOS and Windows treat as one name: `basket.ts` is renamed to `Basket.ts` while `total` changes; `invoice.ts` is rewritten as `Invoice.ts`, so git reports a deleted and an added file, and both declare `invoice`. `checkout`, in the unchanged part of `shop.ts`, calls it. Each symbol has only its own file's lines, on every OS |

## Format

`base/` and `head/` are plain TypeScript source folders (each with its own
`tsconfig.json`) — not git repos. No `.git` directory is committed here:
nesting one inside this repo would make git treat it as a submodule.

At test time, `packages/core/test/helpers/build-fixture-repo.ts` builds a
throwaway git repo in a temp directory: copies `base/` in and commits it,
then replaces the whole tree with `head/` and commits that, returning both
commit SHAs. The head commit mirrors `head/` exactly, so a file missing from
`head/` is a deletion. This lets tests exercise the real `resolveRevisions`
git-worktree logic instead of a mocked stand-in, while keeping the fixture
sources themselves plain and diffable in DiffThread's own history. Next
to `base/` and `head/` a fixture may hold an `installed/` folder and
always holds its `walkthrough.json` and `walkthrough.txt` snapshots (see
below).

## Walkthrough snapshots

Every fixture also holds `walkthrough.json` and `walkthrough.txt`: the
Walkthrough `diffthread analyze` gives for it, as `--json` and as the
readable text. `packages/cli/test/fixture-walkthroughs.test.ts` runs
`analyze()` once and `buildReviewPackage()` twice on each fixture, through
the real git adapter, and checks that every run gives these files byte for
byte, that no temp or absolute path appears, that
every changed line of the diff is in exactly one story step or entry, that
every piece of diff in a step or entry shows a line of code, and that a
change has a `line` exactly when it has no hunks. It also checks
`edgeUses`, read back from the JSON: each entry's edge is listed elsewhere
in the Walkthrough and only once, every listed edge has an entry, an entry
has no uses exactly when it is a shared template or styles file's link
back to a class, its uses are on one side and in one file (several only
from a class's `<template>`, when it links several template files) and
strictly increasing by file, then position, a `filePath` is never `from`'s
and `exact` is never `true`.
The code at each use is read from its own file: its `filePath` as given on
its side, else `from`'s file, on base through the file's base path (its
`oldFilePath` when it was renamed). An exact use names a link's target as
a whole word (for a constructor, it may be `super` or the class's
`extends` entry) or is part of a gap's hint; a class's link to its own
template or styles is a whole string literal; and an inexact use covers a
whole string literal or the whole template file.
It reads `facts` back the same way. They are sorted and each is listed once. A
`gap` is on exactly the symbols an unresolved edge starts in, the page warns of
a gap on the same ones, and for `react-state` they are also written out by hand
in the test. `widely-used` is on exactly the changed symbols with enough users:
the distinct symbols with a use of it in the new code (the old code for a
removed symbol), plus its hidden callers. `callers-not-updated` is on every
changed signature with an unchanged caller outside the changed generated and
config files, and otherwise only where a caller is hidden. `no-changed-test` is
on nothing while `unresolvedTestImports` has an entry, and otherwise on every
changed symbol that is still there, has a name to import, is attached to no
added or modified test, and is not in the fixture's own list of what its tests
load with a call. A circle's path goes round once, over calls and references in
the new code, from a changed symbol to the start of its closing link and back.

The two review packages are the same bytes. Each is checked against the
fixture's diff and folders (`test/helpers/package-checks.ts`): the ranges
of a symbol are inside its files' text and hold its changed lines, on the
sides it is on; `sources` is exactly the files with a listed symbol, each
with its own path and text; `setAside` is exactly the changed files whose
lines the Walkthrough shows none or only some of, each with its own diff;
and only what the fixture's entry in the test lists as `leftOut` has no
content.

The
commit hashes in them are stable because `buildFixtureRepo` fixes the
commit identity and dates. `buildFixtureRepo` copies only `base/` and
`head/`, so the snapshots never reach the fixture repo.

To update them after a deliberate output change, build first (the test
loads core from `dist`), then rewrite and read every changed file:

```bash
pnpm build
pnpm exec vitest run packages/cli/test/fixture-walkthroughs.test.ts -u
```

A new fixture needs a row in the table above and an entry in that test,
or the test fails. CI never writes snapshots, so a missing one fails there.

## Installed packages

DiffThread resolves package imports from the user's checkout, never from
the temporary worktrees, so some fixtures need packages "installed". A
fixture can't commit a `node_modules/` folder (the root `.gitignore`
ignores it everywhere), so it keeps fake packages in an `installed/`
folder instead. `buildFixtureRepo(dir, { installed: 'installed' })` copies
that folder to `<repo>/node_modules` after both commits, as untracked
files, so it never reaches the worktrees. `links` adds directory links
inside it (junctions on Windows), and `installedAbove` puts it one level
above the repo. Tests remove a package from the copy to simulate a
partial install.
