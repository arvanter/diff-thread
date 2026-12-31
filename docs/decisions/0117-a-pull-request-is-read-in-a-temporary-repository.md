# A pull request is read in a temporary repository

- **Status:** Accepted
- **Date:** 2026-12-31.
- Supersedes part of [0019 Read-only toward the reviewed repo](0019-read-only-toward-the-reviewed-repo.md): which temporary writes a run for a pull request makes, and how its leftovers are known

## Context and Problem Statement

**Why:** the commits of a pull request are often not in the reviewer's
repository, and DiffThread doesn't write there.

## Considered Options

**Rejected:**

- **Fetching in the reviewed repository,** also with the objects sent elsewhere:
  git may then write refs, `FETCH_HEAD`, `shallow` or settings there.
- **`gh` or GitHub's API:** they need a login of their own.
- **A bare temporary repository:** git refuses it where `safe.bareRepository` is
  `explicit`.

## Decision Outcome

**Decision:** git downloads `refs/pull/<number>/head` and the branch to compare
with into an empty repository in one temporary folder, and the two checkouts are
made from that. Removing the folder is the whole cleanup.

- **Only what is missing is downloaded:** the temporary repository borrows the
  objects of the reviewed one (`objects/info/alternates`). From a shallow or a
  partial clone nothing is borrowed, because git fails on what is missing there.
- **Nothing else uses the network.** Only a pull request number or address does,
  and only a remote the repository already has is contacted.
- **git's own sign-in is used,** and nothing is ever asked. The settings for it
  reach the temporary repository through the environment, never through a file or
  an argument.
- **Leftovers of a run that was killed** are removed by the next run: a real folder
  with DiffThread's prefix, whose file `owner` names this computer and a process
  that is gone.
- **The packages and the editor's files** stay those of the reviewer's checkout.

### Consequences

**Known limits:**

- git may renew the time of an object file it borrows. Names, sizes and contents
  stay.
- git gives its own helper for https the address as an argument, as in every fetch.
  An address with a password in it can be seen there while the download runs.
- A run that is killed before it wrote `owner` leaves its folder.
- Over ssh, a host without a dot, or one that starts with the host of the address,
  is taken as an alias of it. The ssh config is not read.
- In a partial clone git itself downloads what a checkout of a branch is missing, as
  it did before.
- Only GitHub keeps pull requests under these names.
