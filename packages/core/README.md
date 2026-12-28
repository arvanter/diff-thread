# @diffthread/core

The data model and analysis pipeline of
[DiffThread](https://github.com/arvanter/diff-thread): it turns a change in a
TypeScript repository into a `Walkthrough`, the same one for the same input.

To use DiffThread, install the command line tool,
[`diffthread`](https://www.npmjs.com/package/diffthread). Use this package to
build something of your own on the analysis:

```ts
import { analyze } from '@diffthread/core';
import * as git from '@diffthread/vcs-git';

const walkthrough = await analyze({ vcs: git, repoRoot: process.cwd(), baseRef: 'main' });
```

The types alone, with no code, are in `@diffthread/core/types`. This is an
early version: until 1.0 a minor release may break the API. The JSON has its
own version, `schemaVersion`.
