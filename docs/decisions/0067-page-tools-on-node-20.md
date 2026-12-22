# Page tools on Node 20

- **Status:** Accepted
- **Date:** 2026-12-20 (DT-024).
- Supersedes part of [0007 CI matrix: ubuntu + windows, both required](0007-ci-matrix-ubuntu-windows-both-required.md): the browser test runs in its own `browser` job on ubuntu only

## Context and Problem Statement

**Why:** dropping Node 20 for test tools alone would drop it for users too,
since the CLI ships the page.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** the page is built with Vite 8 and React 19 and tested with
Vitest, jsdom 28 and Testing Library, plus one Playwright test with
`@axe-core/playwright`. Node 20 stays supported, so not every tool is on
its newest version: Vitest 5, jsdom 31 and `@axe-core/playwright` 4.14
need Node 22. Vitest stays at 2.1.9 with its own Vite 5 beside the page's
Vite 8, and `@axe-core/playwright` is held at 4.13 with `~`.

- **Vitest.** The root config runs `*.test.tsx` in jsdom.
  `packages/web/vitest.config.js` re-exports it, because the package's own
  `vitest run` would otherwise load the page's Vite 8 config and run in
  Node.
- **`pnpm install` warns** that Vite 8 wants a newer `esbuild`. It is an
  optional peer the build doesn't use.
- **The browser test** has its own command, `pnpm test:e2e`, because it
  needs a Chromium download, and runs in CI in a `browser` job on ubuntu
  only. A test can't send Ctrl-C to another process on Windows (Node kills
  it instead), so the Node tests of the server and the command cover
  stopping there.
- **Look.** System fonts and the mockup's neutral colors, light and dark.
  The mockup's two web fonts wait until the page has content; the mockup is
  marked "concept, not final".
- **Not yet:** the `ReviewHost` interface, React lint plugins and React
  Flow. Each comes with the first story that uses it.
