# Using DiffThread

DiffThread has two commands. `diffthread analyze` prints the walkthrough of a change as
text or JSON, and `diffthread view` opens it as a page in your browser. Both make the
same walkthrough.

## What it needs

Requires **git 2.33 or later** on `PATH`, **Node 20.19+, 22.12+ or 24+**, and the repo's
dependencies installed in your checkout (`npm install` or your package manager's
equivalent). DiffThread never installs anything itself: it resolves package imports for
both revisions from your checkout's `node_modules`. If nothing is installed and the code
needs a package, it stops with "dependencies are not installed in your checkout". A
package that is missing from an otherwise installed checkout becomes a warning in the
output instead, unless your tsconfig extends it: then it stops too. Yarn Plug'n'Play
repos have no `node_modules` and are not supported.

## Options

`--base`, `--head`, `--repo-id` and `--project` are for both commands. `--json` and
`--timings` are only for `analyze`, and `--no-open` only for `view` (see [The
page](#the-page)).

- `--base <ref>`: required. Any git ref — branch, tag, or commit SHA.
  DiffThread compares from the merge-base of this ref and head, matching
  a PR's "Files changed" view.
- `--head <ref>`: optional, defaults to `HEAD`. DiffThread compares commits only:
  uncommitted changes are not included (you'll get a warning if tracked
  files have any; untracked files are never included and never warned
  about).
- `--repo-id <id>`: optional. Identifies the repo in the output; defaults
  to the `origin` remote as `host/owner/repo`, else the first other remote by
  name, else the directory name.
- `--project <path>`: optional. The tsconfig to analyse, relative to the
  repository root and loaded at the same path in both revisions; defaults
  to `tsconfig.json`. Use it when the root has no `tsconfig.json` or
  when the app's own config lives elsewhere (for example
  `--project apps/web/tsconfig.app.json`). A config with project
  references is not supported, also when it lists files of its own: point at
  one without them, such as one of the configs it references.
- `--json`: output the full `Walkthrough` as JSON instead of readable
  text, for example to save it to a file
  (`diffthread analyze --base main --json > walkthrough.json`).
- `--timings`: also print how long each analysis stage took, one
  `diffthread: timing <stage> <ms> ms` line per stage on stderr. Stdout is
  unchanged. Nothing is printed when the run fails or is interrupted.

## The text output

By default the output is readable text: a header naming the compared
commits, then the stories, mechanical changes, test changes, unresolved
references and warnings. An empty section is the single line
`<Heading>: none`. An excerpt (the header and the empty sections are left
out):

```text
Story 1: handleOrder
  handleOrder (function, modified) src/handle-order.ts:5
    calculateTotal (function, modified) src/calculate-total.ts:2

Story 2: handleRefund
  handleRefund (function, modified) src/handle-refund.ts:5
    calculateTotal: shown in story 1

Mechanical changes (1)
  src/routes.ts line 2; old line 2: outside-declarations (the rest of this file is in story 1)
```

Each step shows its kind, how it changed and where (the first changed
line, or the old line `in the old code` for removed code), indented
under the step that reaches it. A symbol reached through unchanged code
adds `via` and the unchanged symbols in between; a symbol already shown
in full in another story says `shown in story N`. A mechanical change
that covers only part of a file lists its lines and the stories holding
the rest of the file. Control characters from the reviewed code (in a
name or a path) are written as `\n`, `\r`, `\t` or `\xHH`, so they never
reach your terminal.

## The page

`diffthread view` analyses a change as `diffthread analyze` does, then
starts a small server on your machine and opens its page in your default
browser:

```bash
npx diffthread view --base main
```

`--base`, `--head`, `--repo-id` and `--project` mean what they mean for
`analyze`. While the analysis runs, the command says on stderr what it is
doing. Then it prints the page's address on stdout and serves it until you
press Ctrl-C.

About the command:

- It listens on `127.0.0.1` only, on a free port, and answers only its
  own page: the address holds a key made new for each run, and requests
  from other websites are refused.
- `--no-open` only prints the address. If no browser can be opened (over
  SSH, for example), it prints a note and keeps serving. When you forward
  the port over SSH, use the same port number on both ends.
- Everything the page needs ships inside the `diffthread` package, so it
  works offline.

### What is on the page

- **Overview:** how large the change is, the warnings, and the stories in reading order. A
  good place to start. Warnings are facts from the code, not a verdict: code without one
  can still have bugs.
- **Map:** how the changed code hangs together. Pick something to see what references it
  and what it references. It covers the change and the code near it, not the whole
  repository, and you can look at it in three ways:
  - **By story,** which you see first: to follow the change in reading order.
  - **By folder:** to see which parts of the project use each other.
  - **Boxes of files:** to see which files belong together, and how those groups are linked.
    It can't pick out stories or warnings yet.
- **Code, beside the map:** a piece of code before and after the change. From there you can
  go to what references it and what it references, or to the next piece in reading order.
- **Marks:** mark code as reviewed to see how far you are. The marks are lost when you close
  the page or load it again.
- **Gaps:** what DiffThread couldn't follow and why, and the limits on this run. Check
  these yourself.
- **Set aside:** the changed files and lines that no story shows, such as tests, imports,
  configuration and formatting. Also code that the analysis didn't cover or couldn't
  place: check that yourself too.

### Open code in your editor

"Open in editor" in the code panel opens the file in your copy of the
repository, at the line the panel shows. For removed lines in code that is
still there, that is the line that follows them.

- It takes the editor that is running, else the one in `VISUAL` or `EDITOR`.
  `LAUNCH_EDITOR` goes before all of them:

  ```bash
  LAUNCH_EDITOR=code npx diffthread view --base main
  ```

- If `code` isn't found, run "Shell Command: Install 'code' command in PATH"
  in VS Code, or give the full path of the program.
- An editor that runs in a terminal, such as `vim`, can't be opened this way.
- An editor that DiffThread doesn't know gets the file, the line and the
  column as three arguments when it comes from `LAUNCH_EDITOR`. From `VISUAL`
  or `EDITOR` it gets only the file, and the page says at which line to look.
- If your copy of the file is not the code under review, it opens all the
  same, and the page says that the line may be off.
- The button is off, and says why, for removed code, for a file whose text
  is not part of the review, for a file that is not in your copy, and for a
  link that leads out of the repository.
- On Windows, a file on a network drive or with a `%` in its path can't be
  opened.

## Limits

DiffThread reads every repository with the TypeScript 5.9 it bundles
(through ts-morph), not the TypeScript your repository installs. A
tsconfig that uses an option or value added after TypeScript 5.9 stops
the run with a "could not be read" error, and a repository on a much
older or newer TypeScript can be read slightly differently from how its
own compiler reads it.

Known limits of the git adapter:

- Ref names that depend on the reflog or the clock (`HEAD@{1}`,
  `main@{yesterday}`) are rejected, so the same command always means the
  same commits.
- Attributes come only from the two commits' `.gitattributes`;
  `.git/info/attributes` and your global attributes file are ignored.
  Custom clean/smudge filters and LFS are not run: files are analysed as
  committed.
- Paths that can't exist on your OS (case-only collisions or
  NTFS-invalid names on Windows, names that aren't valid UTF-8 on
  macOS) can't be checked out there.
- Output can differ between git versions; it is identical across machines
  running the same git version.

## Exit codes

| Code | When                                                     |
| ---- | -------------------------------------------------------- |
| 0    | Done. Also when you stop `view` while it serves its page |
| 1    | An error. The reason is on stderr                        |
| 130  | Stopped by Ctrl-C (SIGINT) during the analysis           |
| 143  | Stopped by SIGTERM during the analysis                   |
