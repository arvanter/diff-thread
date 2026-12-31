# DiffThread

Deterministic, guided walkthroughs of code changes.

A large change set usually reaches its reviewer as a wall of diffs in file
order, leaving them to work out how the pieces connect. DiffThread reads
the change the way a compiler does and turns it into a guided
walkthrough: changes grouped into **stories** (one per entry point),
ordered the way calls and data actually flow through the code, with each
step showing one symbol's diff alongside where it sits in that flow.

The analysis is built around two seams: a pluggable source of changes
(version control) and a static analyser for the language. Today that
means **TypeScript projects in git repositories**. The data model and
package boundaries are designed so other sources and, later, other
languages can be added without reshaping the output.

## Status

**M1 nearly done, M2 started.** `diffthread analyze` works: it reads a
change in a TypeScript repository and prints its stories as text or JSON.
The M1 epic, [EP-001](https://github.com/arvanter/diff-thread/issues/1),
has a few stories left. The local web page of M2
([EP-002](https://github.com/arvanter/diff-thread/issues/44)) has
started: `diffthread view` shows an overview of a change, a map of its
stories, the code beside it, its gaps and what was set aside. You can mark
code as reviewed there and open it in your editor. See `docs/ROADMAP.md`
for the milestone plan.

## Principles

1. **Deterministic.** The graph, grouping, and ordering come only from
   static analysis (for TypeScript, the TypeScript compiler). No LLM is
   involved in producing the walkthrough. Same input, same output,
   always.
2. **Human-first.** The output is for a person reviewing a PR. Readability
   of the walkthrough matters more than completeness of the graph.
3. **Honest about gaps.** When a call can't be resolved statically
   (dependency injection, callbacks, event emitters, dynamic access), it's
   recorded as an unresolved edge with a reason. Never guessed, never
   hidden.
4. **LLM as support, later.** An MCP server (M4) will expose the same
   structure for an LLM to summarise or discuss — after the deterministic
   core works, and never as part of producing the walkthrough itself.

## Packages

| Package            | npm name              | Role                                                                           |
| ------------------ | --------------------- | ------------------------------------------------------------------------------ |
| `packages/vcs-git` | `@diffthread/vcs-git` | git adapter — worktree checkout, raw diff retrieval                            |
| `packages/core`    | `@diffthread/core`    | data model + analysis pipeline                                                 |
| `packages/cli`     | `diffthread`          | `diffthread analyze` and `diffthread view` — thin CLI around core              |
| `packages/web`     | `@diffthread/web`     | the page `diffthread view` serves; private, shipped inside `diffthread` itself |

See `docs/ARCHITECTURE.md` for how they fit together and why the
boundaries are drawn where they are.

## Development

To build and test DiffThread from a fresh clone (requirements, install,
build and checks), follow
[Getting set up](CONTRIBUTING.md#getting-set-up) in `CONTRIBUTING.md`.

## Running against a real repo

The true test of M1 is whether the story ordering actually feels right on
a real, large pull request — fixtures can prove the mechanics work, but
not that the output is useful. To try it:

```bash
cd /path/to/some-other-typescript-repo
npx diffthread analyze --base main
```

If the ordering feels wrong on a real PR, that's exactly the kind of
feedback M1 exists to surface — see the "Open design questions" in
`docs/ROADMAP.md` for the specific judgment calls (cycle handling,
shared-symbol ownership) most likely to need adjusting based on that
feedback.

## Contributing

Start with [Getting set up](CONTRIBUTING.md#getting-set-up), which takes
you from a fresh clone to passing checks, then the ticket → plan →
implement → review workflow in `CONTRIBUTING.md`. No AI tooling is
required.

## License

MIT — see `LICENSE`.
