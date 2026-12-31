# @diffthread/vcs-git

The git adapter of [DiffThread](https://github.com/arvanter/diff-thread). It
works out what a branch or a pull request on GitHub is compared with, downloads
the pull request into a temporary folder, checks out both sides of the change
into temporary worktrees, gives their unified diff, and removes everything
afterwards. It needs git 2.33 or later.

It is made to be passed to
[`@diffthread/core`](https://www.npmjs.com/package/@diffthread/core), whose
README has an example. To use DiffThread, install
[`diffthread`](https://www.npmjs.com/package/diffthread) instead.
