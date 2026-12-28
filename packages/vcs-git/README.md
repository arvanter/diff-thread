# @diffthread/vcs-git

The git adapter of [DiffThread](https://github.com/arvanter/diff-thread). It
checks out the merge-base and the head of a change into temporary worktrees,
gives their unified diff, and removes the worktrees afterwards. It needs git
2.33 or later.

It is made to be passed to
[`@diffthread/core`](https://www.npmjs.com/package/@diffthread/core), whose
README has an example. To use DiffThread, install
[`diffthread`](https://www.npmjs.com/package/diffthread) instead.
