# The page ships inside the CLI package

- **Status:** Accepted
- **Date:** 2026-12-20 (DT-024).
- Partly superseded by [0092 The map of the stories](0092-the-map-of-the-stories.md): the notices list leaves out packages of types and `react-compiler-runtime`, which the page doesn't bundle

## Context and Problem Statement

**Why:** one install, nothing to download at run time, and the licenses of
what the page bundles travel with it.

## Considered Options

Not recorded.

## Decision Outcome

**Decision:** `packages/web` builds the page with Vite, and the CLI's
build copies it into `dist/page/` with a small Node script, so it works on
Windows. The CLI depends on `@diffthread/web` as a dev dependency only:
`pnpm build` then builds the page first, users never install it, and the
web package stays private. Changesets' version step accepts a dev
dependency on a package on its ignore list (checked by running it). The
CLI's `files` is `dist`, so the published package holds the compiled CLI,
the page and LICENSE, and no longer its source, tests and build info.

- **Licenses.** Vite's `build.license` writes the licenses of the bundled
  packages to `THIRD-PARTY-NOTICES.md`. A test checks that it lists
  exactly the page's `dependencies` and the packages they depend on, read
  from their own `package.json` files, each with its license text, so a
  package bundled later without a notice fails it. The name has no
  "LICENSE" in it: pnpm copies the repository's LICENSE into a package only
  when no file name in the package contains "LICENSE".
- **Nothing inline.** Vite inlines no file as a `data:` address
  (`assetsInlineLimit: 0`), which the security policy would block, and
  `index.html` links an icon: without one the browser asks for
  `/favicon.ico`, which has no key, is refused and shows as a console
  error.
