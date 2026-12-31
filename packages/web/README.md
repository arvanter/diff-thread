# @diffthread/web

The page that `diffthread view` serves: a React app built with Vite to plain static
files. It is private and never published on its own. The CLI's build copies the built
page into the `diffthread` package, which serves it from the reviewer's machine (see
[How the page gets into the
CLI](../../docs/ARCHITECTURE.md#how-the-page-gets-into-the-cli-and-the-order-of-the-build)).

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

## Read more

- [How the page works inside](ARCHITECTURE.md): its folders, where a new file goes, the
  rules for its code, and its tests.
- [The design system](../../docs/designs/design-system.md): how it looks, and what each
  color, size and component is for.
- [The overview](../../docs/ARCHITECTURE.md): how the packages work together.
