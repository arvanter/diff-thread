# @diffthread/web

The page that `diffthread view` serves: a React app built with Vite to
plain static files. It is private and never published on its own. The
CLI's build copies the built page into the `diffthread` package, which
serves it from the reviewer's machine (see `docs/ARCHITECTURE.md`, "The
page and the local server").

Today it has an overview of the change, a map of its stories, its folders or
its boxes of files with the code of each piece beside it, its gaps, and what was
set aside. A path can be followed through the map and the code, and code can be marked as reviewed
and opened in the reviewer's editor. More comes with the later stories of the
M2 epic, [EP-002](https://github.com/arvanter/diff-thread/issues/44).

- `src/ui/values.ts` is the same for the TypeScript: those of the sizes that it
  counts with, by the same names. `test/values.test.ts` compares the two files.

## Build and test

From the repository root:

```bash
pnpm build      # builds this page first, then copies it into packages/cli/dist/page
pnpm test       # includes this package's tests
pnpm test:e2e   # opens the packed CLI's page in Chromium (after pnpm build)
```

`pnpm test:e2e` needs Playwright's Chromium once per machine:
`pnpm --filter diffthread exec playwright install chromium`.

For this package alone: `pnpm --filter @diffthread/web build` (output in
`dist/`), `pnpm --filter @diffthread/web test` and
`pnpm --filter @diffthread/web typecheck`.
