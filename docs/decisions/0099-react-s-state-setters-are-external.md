# React's state setters are external

- **Status:** Accepted
- **Date:** 2026-12-25 (DT-041).
- Supersedes part of [0041 Change graph edges: what is repo code, and how a target is classified](0041-change-graph-edges-what-is-repo-code-and-how-a-target-is-classified.md): a call to the setter of React's `useState` gives no edge, though it goes through a local variable

## Context and Problem Statement

**Why:** in `const [open, setOpen] = useState(false)`, `setOpen` is React's
own function. A call to it goes into a package, and such calls give no edge.
But it goes through a local variable, so it was a gap, by rule 5 of
[0041 Change graph edges: what is repo code, and how a target is classified](0041-change-graph-edges-what-is-repo-code-and-how-a-target-is-classified.md).
On a large React change, 54 of the 70 gaps were such calls. A gap has to mean
that DiffThread couldn't follow the code, or a reviewer stops looking at them.

Here the target is known, so this is no new exception to "Honest about gaps".
The risk is on the other side: a function of the repo that is taken for
React's is a call that is silently dropped.

## Considered Options

**Rejected:**

- by the name of the variable (`setOpen`): any function can have such a name;
- by type (`Dispatch<SetStateAction<…>>`): a function of the repo can have
  that type too, such as a prop, or what the repo's own hook gives back;
- everything that comes out of a call into a package: `map.get(key)` and
  `useCallback(…)` hand back the repo's own functions;
- following each import to where it ends, through the repo's own files:
  TypeScript also follows the type of a value. When a file has
  `const own = { ...React, useState: traced }`, with React's type, and
  `export default own.useState`, the import of it ends at React's function,
  while the repo's code runs;
- hiding these calls on the page or in the text only: the JSON would still
  call them gaps;
- a reason or a kind of edge of their own: it changes the Walkthrough, to say
  what is said of no other call into a package.

## Decision Outcome

**Decision:** a call that would be `local-variable` gives no edge when its
variable is the setter of React's `useState`. All of this has to hold:

1. The variable is the second one of an array pattern
   (`const [, setOpen] = …` too), directly: without a default value or `...`,
   and not in a pattern inside another. So it is what stands at that place,
   and nothing else.
2. The pattern is that of a `const`, so the variable never holds another
   function.
3. Its value is a call, through parentheses, type assertions, `satisfies`
   and `!`.
4. What is called is imported from React by the same file: a name taken
   from it (`import { useState }`, under another name too), or `useState` of
   React as a whole (`import React`, `import * as React`,
   `import React = require('react')`). The import has to find a file of the
   package `react` or `@types/react`, so an alias to a file of the repo
   doesn't count, and the name may stand for nothing else beside it.
5. The function is named `useState` there, and every declaration of it is in
   that package. A repo that adds an overload of its own, or writes React's
   types itself, keeps its gaps.

A file is in the package when `react` or `@types/react` is the folder right
after the last `node_modules` in its path. Letter case doesn't count: on macOS
and Windows, a single `import 'React'` can give the whole package that name.

So a call is left out only when the function it calls is React's own by all
that the types say. Whatever the repo could own there stays a gap.

**Only `useState`.** What other hooks give back can be the repo's own code: the
`dispatch` of `useReducer` runs the repo's reducer, and `useCallback` and
`useRef` hand back what they were given. So can the first of the pair, the
state. React has a few more functions of its own, such as the second of
`useTransition`. They can follow when they turn out to matter.

**A function that is passed to the setter** (`setCount(addOne)`) is treated as
in any call into a package, such as `list.map(addOne)`: a declared function of
the repo is linked where it is named, and the code of one written in place is
followed.

The rest of that rule 5 stays, and so does the order of the rules: React not
being installed is still `unresolved-import` and `any-typed`.

### Consequences

**Known limits:**

- These are React's setters too, and stay gaps, since a gap too many is better
  than code that is hidden:
  - `const state = useState(0)` that is taken apart later, `useState(0)[1]`, a
    choice between two calls, and a setter with a default value;
  - `useState` or React under another name in the same file
    (`const { useState } = React`);
  - `useState` or React passed on by a file of the repo or by another package;
  - React through `require` in a JavaScript file, as a global without an
    import, or with `import { default as React }`;
  - rarer ways to write it, such as `(0, React.useState)(0)` or
    `const { 1: setOpen } = useState(0)`.
- A prop, a parameter or a local variable that is passed to a setter
  (`setCount(props.next)`) leaves no gap and no link, though React runs it. The
  same goes for `list.map(props.next)`. Until now the gap of the setter stood at
  that place.
- The types say what React is, not the code that runs. Other code behind the
  name can't be seen: a tool that puts another module in the place of `react`
  while it builds, a package `react` of the repo's own workspace beside an
  installed `@types/react`, or a file that sets `React.useState` while the
  program runs.
- With an alias in `package.json`
  (`"react-18": "npm:react@18"`), the folder can have the name of the alias or
  that of the package. That depends on the package manager, and so does whether
  the setters are gaps.
