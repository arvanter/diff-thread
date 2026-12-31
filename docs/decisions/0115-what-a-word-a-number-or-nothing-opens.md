# What a word, a number or nothing opens

- **Status:** Accepted
- **Date:** 2026-12-31.
- Supersedes part of [0013 Diff base: merge-base, commits only](0013-diff-base-merge-base-commits-only.md): where the comparison starts for a branch that is merged already, when the command is not given only `--base`

## Context and Problem Statement

**Why:** to open a change, a reviewer first had to look up its commits and its
base. A branch that was merged already opened as an empty page, because its
merge base is the branch itself.

## Considered Options

**Rejected:** core's `VcsAdapter` taking the word, because core would carry a
word it can't understand, and would check everything out before the command can
say what it chose. Also a guess between two main branches, and an empty page
for a branch without changes of its own.

## Decision Outcome

**Decision:** `view` and `analyze` take one word, which `findRevisions` in
`@diffthread/vcs-git` reads. It gives the names to show and an adapter that is
tied to the commits it found.

- **A pull request** is a number, `#` with a number, or a web address with
  `/pull/<number>`. Everything else is a name, and `--head` is always a name.
- **A name** is a local branch, else a branch of the first remote (`origin`, or
  the first by name), else what git itself makes of it.
- **Nothing** is the branch that is checked out.
- **The main branch** is what the remote's `HEAD` points to, else the only one
  of its `main` and `master`, else the only local one of these two. With none
  or two, the command stops and asks for `--base`.
- **A branch that was merged with a merge commit** is compared from the merge
  base it had just before that. The merge is the oldest commit on the
  first-parent line of the base that descends from the branch.
- **A branch without commits of its own** stops with a message.
- **With `--base` and without a word,** also with `--head`, nothing changed: git
  reads the names, and a merged branch is still empty there.

### Consequences

**Known limits:** without a pull request number nothing is fetched, so the main
branch is as of the last `git fetch`. A branch that was merged by fast-forward
has no merge to find, and counts as one without commits of its own.
