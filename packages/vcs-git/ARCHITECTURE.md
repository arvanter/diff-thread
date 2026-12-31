# Architecture of `@diffthread/vcs-git`

How the git adapter works inside, and why. Why it is a package of its own is in [the
overview](../../docs/ARCHITECTURE.md#why-vcs-git-is-a-separate-package).

## What it compares

DiffThread compares **commits only**: the base is the merge-base of base and head
(PR "Files changed" semantics), or for a merged branch that `findRevisions` was asked
for, the merge-base from just before its merge. Head defaults to `HEAD`. Both are
checked out into temporary worktrees that name the process they belong to, so uncommitted
or untracked files never reach the analysis. Absolute paths live only in the
runtime `ResolvedRevisions`, never in the Walkthrough JSON.

There are two ways in:

- **`resolveRevisions`** takes two refs and checks them out.
- **`findRevisions`** first works out what a word means, what to compare with, and
  where a merged branch started. It gives the names to show at once, and an adapter
  that checks the commits out later. See DECISIONS.md, "What a word, a number or
  nothing opens".

## A pull request

`pull-request.ts` asks the remote once (`ls-remote`) whether the pull request is there
and what the main branch is. The download waits until core asks for the checkouts, so
that core's cleanup and stop cover it. `temporary-repo.ts` then makes one folder:

```text
diffthread-XXXXXX/
  owner        the process and the computer it belongs to, for the sweep
  no-settings  an empty file in place of the reviewer's global git config
  hooks/       empty, so that no hook runs
  repo/        the temporary repository, which borrows the reviewed one's objects
  base/ head/  the two checkouts, made from repo/
```

The reviewed repository is only read, and its `.git/worktrees` is left alone. See
DECISIONS.md, "A pull request is read in a temporary repository".

Rules for git calls that use the network:

- **They go through `runNetworkGit`,** which never lets git ask for anything, and
  ends git with all it started when the run is stopped (outside Windows git leads a
  process group of its own for that): git's helper for https would
  otherwise go on and keep the folder in use.
- **No address with a password in it** goes into a message, a file or an argument.
  `sign-in-settings.ts` hands the settings on in the environment.

## Its decisions

They are listed under [Git and diff input](../../docs/DECISIONS.md#git-and-diff-input)
in the index of the decisions.

## Testing

The tests make real git repositories in a temporary folder (`test/helpers/make-repo.ts`)
and run git itself on them. No test uses the internet: "GitHub" is a bare repository on the
same computer, to which `insteadOf` leads the address, or a small server that the test
starts (`test/helpers/git-server.ts`).
