# Architecture of `@diffthread/vcs-git`

## What it compares

M1 compares **commits only**: the base is the merge-base of base and head
(PR "Files changed" semantics), head defaults to `HEAD`, and both are
checked out into temporary, PID-locked worktrees, so uncommitted or
untracked files never reach the analysis. Absolute paths live only in the
runtime `ResolvedRevisions`, never in the Walkthrough JSON.
