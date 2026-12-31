# Roadmap

## M1 — CLI walkthrough as text/JSON

`diffthread analyze [<branch or pull request>] [--base <ref>] [--head <ref>]
[--project <tsconfig>]` run inside a single TypeScript repo, on one tsconfig
(the nearest one that holds the changed code, or the one `--project` names).
Angular templates and styles are linked to their components. Compares two **commits** — the
merge-base of base and head, and head (default `HEAD`) — exactly as a PR's
"Files changed" view does; uncommitted changes are not included. Outputs
the walkthrough as JSON (`--json`) and as readable text in the terminal
(default). **Make-or-break milestone**: it proves the ordering feels right
on real PRs, not just fixtures.

Status: the pipeline, the text and `--json` output, and the fixture
snapshots are implemented, and the story order was judged on real pull
requests (DT-008). The M1 epic,
[EP-001](https://github.com/arvanter/diff-thread/issues/1), stays
open for its remaining stories.

## M2 — Local web UI

`diffthread view` serves a local page from the reviewer's own machine: an
overview of the change, a map of its stories, and the code before and
after for what is selected. The design is
[DS-001](https://github.com/arvanter/diff-thread/issues/42), the
work is the M2 epic,
[EP-002](https://github.com/arvanter/diff-thread/issues/44).

Status: started while M1 is still open. `diffthread view` analyses a
change and serves a page with its overview, a map of its stories, the code
of each piece beside it, its gaps and what was set aside (`packages/web`,
Vite and React, with React Flow to move and zoom the map). A story, a piece
of code, a link or a circle can be followed through the map and the code.
Code can be marked as reviewed and opened in the reviewer's editor.
Code that no changed test imports is marked, though not as a warning.
The map can also be grouped by folder, to see which parts of the
repository the change ties together, or in boxes of files that mostly use
each other, with a line where one box uses another.
Still to come: the rest of the map laid out by what uses what, in place of the
one by story (agreed, see
[DS-001-map-layout.md](designs/DS-001-map-layout.md)); a design system for
the page (agreed and partly built, see
[design-system.md](designs/design-system.md)); and judging the page on real
changes (story 8).

The page shows only what one run of the analysis collected. Exploring past
the context frontier M1 marks is not in this version (see the technical
design, `docs/designs/DS-001-web-ui-for-understanding-a-change-technical.md`).

## M3 — Data trace

For a changed type or interface, show where that shape is produced and
consumed across the repo. Builds on `Step.inputTypes` / `Step.outputTypes`
/ `Step.hasChangedTypes`, already present in the M1 data model so this
doesn't require a schema change when the time comes.

## M4 — MCP server

Expose stories, steps, and symbol context to LLM tools. Still no LLM call
_inside_ DiffThread's own pipeline — this is read-only exposure of
already-computed, deterministic structure to something else's LLM calls.
Includes letting a tool ask to explore past the context frontier M1
marks — itself a deterministic expansion, not an LLM-chosen one.

## Before going public

What was done before the repo went public:

- [x] **Move planning to a public board.** The epics, tickets and plans
      are GitHub issues on the DiffThread Project board, `.ai/` is no
      longer tracked, and CONTRIBUTING.md points contributors at the board
      (see DECISIONS.md, "Planning lives in GitHub Issues"; it replaces the
      earlier Trello plan).
- [x] **Make the Project board public.** Its issues show once the repo is
      public too.
- [x] **Decide what happens to git history.** The history was rewritten
      once, and the repo moved to a new one that starts from it (see
      DECISIONS.md, "The repo moved to `arvanter/diff-thread` with a
      rewritten history").
- [x] Review `docs/DECISIONS.md`, the decision records in `docs/decisions/`
      and the fixtures for anything internal.
- [x] **Publish the first version to npm,** so that the command in the README
      is ours.

And right after:

- [x] **Turn on private vulnerability reporting,** which `SECURITY.md` points to.
- [x] **Let CI run on a pull request from a fork only after a maintainer's yes.**

## Later add-ons

- **C# as a second language** (decided 2026-11-30, see
  `docs/DECISIONS.md`, "C# as the second language"). A Roslyn-based
  analyser behind the language seam, producing the same Walkthrough. Its
  feasibility and cost were measured in the DT-002 spike (Q8): feasible
  on an older C# repo, approach decided (see DECISIONS.md, "C#
  analyser: Roslyn from static project files"); SDK-style projects not yet
  measured; milestone not yet set. Its epic starts by drawing the
  language seam as a package boundary: the ts-morph code in core
  (project loading and the stages built on it) moves into a TypeScript
  language-adapter package behind an interface, the way `VcsAdapter`
  keeps git out of core, so each language ships as its own package
- Reading repositories on other TypeScript versions with a matching
  compiler, instead of the one bundled TypeScript (see DECISIONS.md,
  "Bundled TypeScript: 5.9 through ts-morph 27")
- Monorepo project references (multiple `tsconfig.json`s in one repo)
- Merging PRs from multiple repos in one organisation into a single view
  — this is why `SymbolId`/`RepoRef` carry repo identity from M1 onward
- More of GitHub's pull requests than opening one by its number, such as
  its comments
- Self-review of uncommitted work (working-tree mode: include staged,
  unstaged and untracked changes) — deferred from M1, which reviews
  commits only
- Edges through HTTP calls, queues, and event triggers (currently: these
  are exactly the kind of thing that becomes an unresolved `Edge`)

## Open design questions

Carried forward from scaffolding — these need resolving before or during
M1 implementation, not after:

1. **Story ordering with cycles.** _Resolved 2026-12-13 by DT-005: one
   entry point per cycle nothing outside reaches, the first in symbol order;
   the walk breaks a cycle at the edge back into the story (see
   DECISIONS.md, "Story ordering: cycles")._ `orderStories` must detect a repeated
   symbol mid-walk and stop recursing rather than loop. Where the cycle
   is "broken" (which occurrence becomes the back-reference) affects
   whether the resulting order reads naturally to a reviewer. Needs a
   concrete rule, validated against the `cycle` fixture and at least one
   real-world cyclic PR.
2. **Shared-symbol ownership.** _Resolved 2026-12-13 by DT-005: entry
   points sort by path and declaration position, the first story to reach a
   symbol shows it, and a symbol in three or more stories gets its own story,
   first (see DECISIONS.md, "Story ordering: entry points, steps and via" and
   "Shared-symbol ownership")._ When a symbol is reachable from multiple
   entry points, it renders in full in exactly one `Story`. The current
   plan is "first entry point to reach it, in entry-point order" — but
   entry-point order itself needs a deterministic tie-break (file path?
   declaration order in the diff?) since iteration order of an
   intermediate `Map`/`Set` must never leak into the output (determinism
   principle). The DT-002 spike adds a candidate rule: a symbol reached
   from many entry points gets its own story, placed first (see the M1
   epic, story 5).
3. **Performance of dual type-checking.** _Resolved 2026-12-02 by the
   DT-002 spike: affordable, no M1 optimisation (see DECISIONS.md,
   "Analysis performance")._ Loading two full ts-morph
   `Project`s (base + head) for a large repo is the most likely place M1
   feels too slow to be usable on a real PR. Needs a benchmark against a
   real large repo before deciding whether e.g. incremental/scoped
   project loading is needed for M1 or can wait.
4. **Signature-change blast radius.** _Resolved 2026-12-11 by DT-004b:
   unchanged callers within two incoming hops are flagged
   `affectedBySignatureChange` (see DECISIONS.md, "Affected by a
   signature change")._ A `signature-changed` symbol should
   make its _unchanged_ callers show up as context — how many hops out,
   and how that interacts with "one hop out" for ordinary call edges, is
   not yet fully specified.

**Status (2026-11-21):** the M1 epic
([EP-001](https://github.com/arvanter/diff-thread/issues/1)) assigns each question to a
story and records a proposed default — Q1/Q2 in DT-005, Q3 in the DT-002
feasibility spike, Q4 in DT-004. Q4's "one hop out" baseline has since
changed: context depth is 3 hops outgoing / 2 incoming (see
`docs/DECISIONS.md`, "Context depth: incoming depth 2, frontier symbols
carry their location"). Each question is resolved
when its story's plan records the final rule as a decision record (see
`docs/DECISIONS.md`).
