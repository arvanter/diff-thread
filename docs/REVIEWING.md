# Reviewing a change

What to look for in the review gate that
[`CONTRIBUTING.md`](../CONTRIBUTING.md#the-review-gate) describes.

## Failures to hunt for

Beyond ordinary logic errors:

- Output order that depends on `Map`/`Set` insertion order, AST traversal order or `readdir` order with no explicit tie-break — fine on the fixture, flips on a refactor or another OS.
- Floating or fuzzy heuristics (e.g. matching a hunk to a symbol by approximate position) that could resolve differently across runs of the same diff.
- An unresolvable reference (DI, callbacks, event emitters, dynamic property access) that is guessed at or silently dropped instead of surfacing as an unresolved `Edge`.
- Behaviour that only holds on the small fixtures: large real-world repos, renamed or deleted files, binary files, empty diffs, files outside the `tsconfig.json` project.
- Windows vs POSIX differences: path separators, CRLF line endings in diffs and fixtures, case-insensitive paths (CI runs both).
- Any write to, or state change in, the reviewed repo (it must stay read-only).
- Incorrect narrowing of the `Edge`/`StoryStep` discriminated unions.
- A "no real change" verdict (formatting-only, same signature) that compares each symbol's text on its own and misses what changes behaviour around it: symbol order, statement boundaries moved by a line break (ASI), comments outside the span, or printer output that depends on how the node was built.
- Line numbers taken from TypeScript's line map, which also breaks at a lone `\r`, U+2028 and U+2029, where git counts `\n` only.
- A tie-break on absolute file paths (temp worktree, the user's checkout, the lib folder): they differ per machine and OS; compare repo-relative paths, repo code before external.
- Work that runs over the whole program on every run (an `Array.includes` inside a loop over files, repeated directory listings), even when the diff can't need it: fine on fixtures, seconds on a large repo.
- A per-side owner that differs between base and head only because something around it changed, which splits one edit into a false `removed` + `added`.
- A separate rule for which symbols can be linked or searched, kept apart from the walk that actually makes the edges: the two drift, and callers go missing with nothing in the output to show it.
- A stage whose output keeps a promise (every change shown exactly once, every `via` symbol in `context.symbols`) only because its caller passes the right input, with no check: a future caller breaks it silently. Check the promise where it is made, and throw on a breach as a pipeline bug.
- A comparator with tie-break keys whose tests never need any key past the first: give each key a case where it alone decides the order.
- Text the reviewed code controls (names, paths, hints) printed to a terminal without escaping control characters.
- A type lookup tested only on a plain class: try it in strict mode on a receiver that may be undefined, a mapped type (`Readonly<T>`), an intersection, and a union of these.
- A request to the `view` server that is answered, or treated by its path or method, before its `Host`, `Origin` and key are checked.
- A newly bundled package in the page with a license that can't ship under MIT, or that is missing from `THIRD-PARTY-NOTICES.md`.

## Before you trust a green PR

A PR runs its own version of the checks. Read any change to `.github/`, to the
`scripts` of a `package.json`, to the `vitest.*` files and to `.claude/`
first, also before you check the branch out: building or testing it runs its
code on your machine.

## Severity

- Output that is not deterministic is Critical.
- A finding on determinism is at least Medium, even a theoretical one, unless
  a maintainer judges it unreachable.
- A broken VCS boundary is at least High.

## Trying it by hand

The commands are for this repo, after `pnpm build`. In another TypeScript
repo, give the full path of `index.js` and leave `--project` out.

- **A pipeline stage changed:** run
  `node packages/cli/dist/index.js analyze --base <ref> --project packages/core/tsconfig.json --json`
  and check that the Walkthrough shows what the ticket is about. Run it
  twice: the output is the same, byte for byte. A fixture is no git repo by
  itself; its result is in its `walkthrough.json`, which the tests check.
- **An option or the output format of the CLI changed:** run the same command
  with and without the option and compare.
- **`view`, its server or the page changed:** run
  `node packages/cli/dist/index.js view --base <ref> --project packages/core/tsconfig.json`.
  The page opens and looks right in light and dark, and Ctrl-C returns to the
  prompt at once. With it running, the address with `localhost` in place of
  `127.0.0.1`, and the address without its key, are both refused with 403.
- **A type changed:** `SCHEMA_VERSION` went up if the change is breaking.
- **A fixture was added:** its `base/` and `head/` give the scenario it is
  meant for.
- **The git adapter changed:** try it on a real repo on the system you didn't
  develop on. The reviewed repo is untouched: `git status` is clean and no
  worktree is left behind.
