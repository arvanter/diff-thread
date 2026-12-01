# Fixtures

Each directory here is a small "PR" used to test the analysis pipeline: a
`base/` snapshot (before) and a `head/` snapshot (after), covering one
scenario the pipeline needs to get right.

| Fixture | Scenario |
|---|---|
| `simple-call-chain` | `a` calls `b` calls `c` — basic story ordering |
| `changed-interface` | A type used in several places changes shape |
| `shared-helper` | Two entry points call the same helper — "show once, reference elsewhere" |
| `cycle` | Mutual recursion — story ordering must terminate, not loop |
| `dependency-injection` | A call that can't be resolved statically — must produce an unresolved edge, never a guess |
| `mechanical-only` | Formatting + lockfile changes only — no entry points, everything lands in the mechanical bucket |
| `file-lifecycle` | An added file (at a path containing ` b/`), a deleted file, a pure rename and a rename with an edit — none may go missing from the diff |

## Format

`base/` and `head/` are plain TypeScript source folders (each with its own
`tsconfig.json`) — not git repos. No `.git` directory is committed here:
nesting one inside this repo would make git treat it as a submodule.

At test time, `packages/core/test/helpers/build-fixture-repo.ts` builds a
throwaway git repo in a temp directory: copies `base/` in and commits it,
then replaces the whole tree with `head/` and commits that, returning both
commit SHAs. The head commit mirrors `head/` exactly, so a file missing from
`head/` is a deletion. This lets tests exercise the real `resolveRevisions`
git-worktree logic instead of a mocked stand-in, while keeping the fixture
sources themselves plain and diffable in DiffThread's own history.
