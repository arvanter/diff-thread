# The project is chosen from the changed files

- **Status:** Accepted
- **Date:** 2026-12-31.
- Supersedes part of [0027 `--project <tsconfig>` is part of M1](0027-project-tsconfig-is-part-of-m1.md): which tsconfig is used without `--project`

## Context and Problem Statement

**Why:** without `--project` only a `tsconfig.json` at the top of the repository
was tried, and many repositories have none, or one that holds other code than
the change.

## Considered Options

**Rejected:**

- **Always asking,** when several projects hold the change: of the last 60 merged
  pull requests of this repository, 50 open without a question by the rule below.
- **Telling a project of tests from what it holds:** it took the app of a new Vite
  project for one. Its name says it better.
- **Letting tests decide:** a test beside the code is often in another project, so
  almost every change would lie in two.

## Decision Outcome

**Decision:** the stage `choose-project` runs when no project is given, between
reading the diff and loading the code.

- **The files that count** are the changed script files that are not lockfiles,
  generated, configs of tools or tests, nor helpers that only projects of tests
  hold. When none is left, the tests and helpers count.
- **The projects** are the `tsconfig*.json` files from each file's folder up to
  the top, and what they reference. One can be opened when it is there on both
  sides and has no references.
- **A file is in** the projects that name their files and list it or reach it by
  imports; else in a `tsconfig.json` above it that names none. Code that is not a
  test is in a project of tests only when no other project holds it.
- **A config names its files** with `files` or `include`, or with `exclude` alone.
  With `exclude` alone it doesn't when it is a base for others: it has the word
  `base` in its name, or a config that was read in another folder extends it.
- **When projects hold all these files,** the nearest is used, and nobody is
  asked. In this order: it lists the files; it shares more folders with them, then
  has fewer of its own; it lists no tests; it is called `tsconfig.json`; its path,
  by code point.
- **When none holds them all,** each file counts for its own nearest project. One
  such project is used. With several the reviewer picks from a list in the
  terminal, and where nobody can pick, the command stops and prints the command
  for each.
- **When no project can be used,** the command stops, says why and names
  `--project`.

What was chosen, and how many changed files it leaves out, is said on stderr
before the code is loaded.

### Consequences

**Known limits:** one project is opened at a time. A change without any TypeScript
or JavaScript file needs `--project`. When the files lie in more than eight projects,
imports are not followed to find one that holds them all: the command asks at once.
The choice can also depend on the computer: the files of a config that extends one
from a package aren't known when that package isn't installed, and on Windows the
patterns of a config ignore upper and lower case, as they do for TypeScript.
