# Architecture of `@diffthread/vcs-git`

How the git adapter works inside, and why. Why it is a package of its own is in [the
overview](../../docs/ARCHITECTURE.md#why-vcs-git-is-a-separate-package).

## What it compares

DiffThread compares **commits only**: the base is the merge-base of base and head
(PR "Files changed" semantics), head defaults to `HEAD`, and both are
checked out into temporary, PID-locked worktrees, so uncommitted or
untracked files never reach the analysis. Absolute paths live only in the
runtime `ResolvedRevisions`, never in the Walkthrough JSON.

## Its decisions

They are listed under [Git and diff input](../../docs/DECISIONS.md#git-and-diff-input)
in the index of the decisions.

## Testing

The tests make real git repositories in a temporary folder (`test/helpers/make-repo.ts`)
and run git itself on them.
