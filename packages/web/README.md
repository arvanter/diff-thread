# @diffthread/web

Placeholder package. Nothing is implemented here yet — this exists to
reserve the workspace slot and npm name ahead of **M2** (see
`docs/ROADMAP.md`).

## Planned scope (M2)

`diffthread view` will serve a local page with:

- **Story list** — the same stories produced by `@diffthread/core`'s
  pipeline, as a navigable sidebar.
- **Flow graph** — the call/reference edges for the selected story,
  rendered as a graph so the shape of the change is visible at a glance,
  not just the list of steps.
- **Diff view** — the before/after diff for the selected step, with its
  incoming/outgoing edges shown alongside.

## Planned stack

- Vite + React
- React Flow, for the graph view

Neither is installed yet. This package has no dependencies and no build
step until M2 work actually starts — see `docs/ROADMAP.md` for sequencing
relative to M1.

## Why a package now, with nothing in it

`packages/web` exists in the workspace from day one so the repo's shape
(`core` / `cli` / `web`) doesn't change later, and so `@diffthread/web` is
reserved on npm before someone else takes the name. It stays `private`
until there's something real to publish.
