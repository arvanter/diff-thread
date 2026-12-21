# Architecture Decisions

Resolved decisions, kept so `/architect`, `/plan`, and `/ticket` don't
re-litigate them. Append new entries; don't edit old ones except to mark
them superseded (and link to what replaced them).

## Resolved

### Package structure: 4 packages, not 3

**Decision:** `vcs-git`, `core`, `cli`, `web` — `vcs-git` split out of
`core` as its own package rather than a `core/src/vcs/` folder.
**Why:** makes the git/non-git seam a package boundary a future
`vcs-<other>` package can fill without `core` changing, not just an
internal convention.
**Date:** 2026-11-16.

### Diff parsing library: `diff` (jsdiff), not `parse-diff`

**Decision:** use the `diff` npm package's `parsePatch` to turn raw
unified-diff text into `DiffHunk[]`, fed by a thin git-specific adapter in
`vcs-git` that only produces the raw text.
**Why:** keeps the parsing layer generic/VCS-agnostic on purpose, so
supporting a non-git source control tool later doesn't require replacing
the parser — only adding a new adapter package that produces the same
unified-diff text shape.
**Date:** 2026-11-16.

### Fixture format: real git repos, built at test time

**Decision:** `fixtures/<name>/base/` and `head/` are plain source
folders, no committed `.git`. `packages/core/test/helpers/build-fixture-repo.ts`
builds a throwaway git repo (`git init`, commit `base/`, commit `head/`)
immediately before a test runs.
**Why:** exercises the real `resolveRevisions` git-worktree logic in
tests (not a mock), while avoiding nested `.git` directories inside this
repo (git treats those as submodules) and avoiding opaque binary `git
bundle` files that can't be reviewed in a normal diff.
**Date:** 2026-11-16.

### CLI argument parsing: commander

**Decision:** `commander` for `diffthread`'s subcommands/flags.
**Why:** de facto standard for Node CLIs with subcommands; avoids
hand-rolling help text and flag validation.
**Date:** 2026-11-16.

### Release process: Changesets

**Decision:** contributors add a changeset describing their change; CI
opens a "Version Packages" PR and publishes to npm on merge.
**Why:** standard for OSS TypeScript monorepos with multiple published
packages (`@diffthread/core`, `@diffthread/vcs-git`, `diffthread`); keeps
changelogs honest without manual bookkeeping.
**Note:** requires an `NPM_TOKEN` secret to be added to the GitHub repo
before the release workflow can actually publish — not something that
can be set up from the local scaffold.
**Date:** 2026-11-16.

### Monorepo task runner: plain `pnpm -r`, no Turborepo

**Decision:** no Turborepo/Nx; `pnpm -r run <script>` is sufficient.
**Why:** three-to-four small packages don't need build caching yet;
revisit if the package count or build time grows enough to justify it.
**Date:** 2026-11-16.

### CI matrix: ubuntu + windows, both required

**Decision:** lint/typecheck/test run on both `ubuntu-latest` and
`windows-latest` as separate parallel jobs; both must pass to merge.
**Why:** the pipeline shells out to git and handles filesystem paths —
cross-platform drift here is a correctness bug given the determinism
principle, not a nitpick to defer.
**Superseded in part:** the browser test runs in its own `browser` job on
ubuntu only; the Node tests of the page, the server and `diffthread view`
still run on both, see "Page tools on Node 20" (2026-12-20).
**Date:** 2026-11-16.

### Package naming: unscoped CLI, scoped libraries

**Decision:** CLI publishes as `diffthread` (unscoped, so `npx diffthread`
works with no scope); libraries publish as `@diffthread/core` and
`@diffthread/vcs-git`.
**Why:** ergonomics for the primary consumer-facing artifact (the CLI)
without giving up scoping for internal libraries.
**Date:** 2026-11-16.

### Review gate: 4 parallel reviewers, not 3

**Decision:** the `/review` command's reviewer set adds a **Determinism
Auditor** to the 3 shared reviewers of the dev-workflow plugin (QA
Auditor, Adversarial Engineer, Architecture Guard).
**Why:** determinism is DiffThread's first-listed principle — a dedicated
pass for unstable sort order, `Map`/`Set` iteration-order leaks,
`Date.now()`/`Math.random()` in pipeline code, and floating
hunk-matching heuristics catches a class of bug the other three
reviewers aren't specifically looking for.
**Date:** 2026-11-16.

### Ticket prefix: `DT-`

**Decision:** `.ai/tickets/` filenames use `DT-NNN-*.md`.
**Superseded in part:** the ID now starts the ticket's GitHub issue title
as `[DT-NNN]` instead of a filename, see "Planning lives in GitHub Issues"
(2026-12-05). The `DT-` prefix itself is unchanged.
**Date:** 2026-11-16.

### Context graph depth: asymmetric, bounded, frontier-marked

**Decision:** around each changed symbol, load unchanged context
**3 hops outgoing** (callees) and **1 hop incoming** (callers), with a
per-symbol caller cap and a total context-symbol cap. Expansion is
breadth-first in the deterministic tie-break order. Any symbol whose
neighbours weren't loaded (depth limit or cap) is marked as **frontier**
with a reason. Stories may connect two changed symbols through unchanged
intermediates ("via" paths); context symbols never become full steps.
Interactive exploration beyond the frontier is M2 (web UI) / M4 (MCP),
not M1.
**Why:** outgoing hops are cheap (walk one declaration body) and are what
link changed code through unchanged code into one story; incoming hops
are a repo-wide reference search per symbol and fan out fast. Frontier
markers keep truncation honest (never silent) and give M2/M4 a hook for
"fog of war" exploration without making M1 output non-static.
**Open:** exact cap values, and whether incoming depth goes to 2 — set by
the M1 feasibility spike (DT-002) and story DT-004's plan.
**Superseded in part:** incoming depth is now 2, see "Context depth:
incoming depth 2, frontier symbols carry their location" (2026-12-02).
Cap values remain open for DT-004.
**Superseded in part:** the **Open:** line is closed: the caller cap is 5
and the total cap 200, see "Context caps: measured values"; level 1 is
admitted in full even past the total cap, and only symbols cut by a limit
are frontier, see "Context expansion: how the graph grows around a change"
(2026-12-11).
**Superseded in part:** exploring past the frontier is not in M2's web UI:
the page shows only what one analysis run collected, see the technical
design `docs/designs/DS-001-web-ui-for-understanding-a-change-technical.md`
(chosen approach, 2026-12-20). M4's exploration is unchanged.
**Date:** 2026-11-20.

### VCS adapter: dependency inversion, CLI as composition root

**Decision:** `core` defines a `VcsAdapter` type (`resolveRevisions` +
`getUnifiedDiff`) and `analyze()` takes one as input. `@diffthread/core`
has no runtime dependency on `@diffthread/vcs-git`; `vcs-git` satisfies
the type structurally without importing `core`. `cli` constructs the git
adapter and passes it in.
**Why:** makes the VCS boundary a compile-time fact rather than a
convention — no `core/src` file can reach git, and a future
`vcs-<other>` package plugs in without `core` changing at all.
**Date:** 2026-11-19 (design review item 2; recorded 2026-11-21).

### Diff base: merge-base, commits only

**Decision:** `--base <ref>` resolves to the merge-base of the base ref
and head — GitHub "Files changed" semantics — and that SHA is recorded as
`metadata.baseCommit` (with `headCommit`). M1 compares commits only:
`--head` defaults to `HEAD`, head is checked out into its own temporary
worktree, and uncommitted/untracked changes are never included (the CLI
warns on stderr when the checkout is dirty). Working-tree mode is a
deferred add-on (see `docs/ROADMAP.md`).
**Why:** DiffThread reviews PRs that are ready for review, which are
commits. Diffing against the base tip would mix the reverse of every newer
base commit into a stale branch's walkthrough. Checking head out
separately keeps untracked files out of the analysed Project, so output
depends only on the two commits.
**Date:** 2026-11-21.

### Diff text contract: git-style extended unified diff; core parses headers

**Decision:** the adapter contract is git-style extended unified diff text
(the format `git diff` emits, and `hg`/`svn`/`jj` emit with `--git`).
Core's `parseDiff` splits it per file at `diff --git`, reads the extended
headers itself (new/deleted file mode, rename from/to, binary, C-quoted
paths), and uses jsdiff only to parse each file's hunk bodies. This
refines "Diff parsing library: `diff` (jsdiff)" above — jsdiff stays, for
hunks.
**Why:** jsdiff 7's `parsePatch` silently drops git's extended headers —
pure renames, binaries and empty files vanish or merge into the next
file's entry (verified 2026-11-21). A format is not a VCS, so parsing it in
core keeps the boundary intact while keeping one text stream as the single
source of truth.
**Date:** 2026-11-21.

### Diff ingestion details (DT-001)

**Decision:**

- Diff flags pinned regardless of user config: **histogram** algorithm,
  3 context lines, indent heuristic on, rename detection with an explicit
  threshold and limit, no colour/prefix overrides/external diff/textconv,
  unquoted non-ASCII paths.
- `\ No newline at end of file` markers leave `DiffHunk.lines` and become
  `oldNoNewlineAtEnd` / `newNoNewlineAtEnd` flags; `DiffHunk.header` is
  removed.
- Temporary worktrees are created locked with the owning PID; startup
  removes DiffThread worktrees whose process is gone, then prunes.
  SIGINT/SIGTERM run cleanup.
- `RepoRef.id`: `--repo-id`, else the `origin` remote (else first remote
  by name) as `host/owner/repo`, else the directory name. `remoteUrl` is
  stored with credentials stripped. `RepoRef.root` leaves the JSON.
- Run-dependent diagnostics (dirty-checkout warning, later `--timings`)
  go to stderr via the CLI, never into the Walkthrough.
- `SCHEMA_VERSION` → `0.2.0` (pre-1.0: breaking change bumps the minor).

**Why:** histogram gives cleaner code hunks; flags avoid a
trailing-newline change rendering as an apparent no-op; PID locks let
concurrent runs coexist while still cleaning up after killed ones (common
on Windows); `host/owner/repo` is clone-protocol-independent and won't
collide across hosts when multi-repo merging arrives.
**Date:** 2026-11-21.

### No run-dependent data in the Walkthrough

**Decision:** the Walkthrough, `metadata` included, carries nothing that
varies between two runs on the same commits: no timestamps (`startedAt`),
no stage timings, no dirty-checkout notice, no cleanup failures. Those go
to stderr through `analyze()`'s `onDiagnostic` (and, in DT-007, the CLI's
`--timings`). `metadata.startedAt` and `metadata.timings` were removed in
schema 0.2.0 (DT-001a). **Do not add them back**, or any other wall-clock
or per-run field. A reviewer seeing one should treat it as a determinism
bug.
**Why:** "same input, same output" has to hold byte for byte so that
Walkthroughs can be snapshot-tested, diffed and cached. The removal was
decided in the M1 epic but recorded only there and deferred to DT-007,
so the scaffold's `startedAt` stayed in the code. Recording the decision
here keeps it from coming back.
**Date:** 2026-11-21 (DT-001a review gate).

### Head ref default lives in the adapter

**Decision:** `analyze()` and the `VcsAdapter` contract take an optional
`headRef`. When it is omitted, the adapter uses its own name for "the
currently checked-out commit" (`HEAD` for git; e.g. `.` or `@` for other
VCSs) and reports the ref it used in `ResolvedRevisions.headRef`, which
becomes `metadata.headRef`. This refines "Diff base: merge-base, commits
only" above: `--head` still defaults to `HEAD` for git users. It also
supersedes the DT-001a plan's note that the default is core policy.
**Why:** `HEAD` is a git token. Keeping it out of core means a non-git
adapter plugs in without core changing, which is the point of the
adapter inversion.
**Date:** 2026-11-21 (DT-001a review gate).

### Repo identity inputs

**Decision:**

- `RepoRef.id` is the first non-blank of: the `repoId` option (CLI
  `--repo-id`), the primary remote as `host/owner/repo`, then the
  repository top level's directory name. If all three are blank (e.g. a
  repo at a drive root with no remote), analysis fails with a clear
  error.
- The directory-name fallback is **deliberately location-dependent**:
  two clones in differently named folders produce different ids, and so
  different JSON. Hosts that need location-independent output pass a
  repo id.
- `RepoRef.remoteUrl` is the remote URL **as configured** (after the
  user's `url.insteadOf` rewrites), with credentials, query string and
  fragment stripped. SSH and HTTPS clones, or different rewrites, give
  different values. The remote configuration counts as input; `id` is
  the stable key, and is lowercased because the major hosts treat repo
  paths case-insensitively.

**Why:** both are inputs the user controls, and the alternatives either
lose information (a constant id) or invent a canonical URL the user never
configured. Being explicit about it keeps the determinism guarantee
honest: same commits _and_ same repo identity give the same output.
**Date:** 2026-11-21 (DT-001a review gate).

### Read-only toward the reviewed repo

**Decision:** DiffThread never changes the user's work: their working
tree, index, refs, config, or other worktrees' registrations. It may make
temporary, non-destructive writes that it owns and always removes: the
two locked worktrees under the system temp directory and their admin
entries in `.git/worktrees/`. The stale sweep only removes entries
DiffThread created (its lock reason, its temp-folder prefix, a dead PID
on this host), never a blanket `git worktree prune`.
**Why:** a review tool must be safe to run on a checkout with work in
progress. Real worktrees were kept over a scratch-index checkout that
writes nothing to `.git`, because the admin entries are harmless and
cleaned up. A blanket prune was removed because it deleted users' own
worktree registrations.
**Date:** 2026-11-30 (DT-001b review gate).

### Ref resolution is pinned to the commit graph

**Decision:** refs that depend on the reflog or the clock (`HEAD@{1}`,
`main@{yesterday}`, `@{-1}`) are rejected; `@{upstream}` and
`@{push}` are allowed. When base and head have several merge-bases
(criss-cross merges), the lowest SHA by code point is used.
**Why:** the same refs on the same commit graph must always give the same
commits. git doesn't document its choice among several merge-bases as
stable.
**Date:** 2026-11-30 (DT-001b review gate).

### VcsAdapter contract: strict typing, abort and cleanup semantics

**Decision:**

- `VcsAdapter` members are function-typed properties, not methods, so
  parameters are checked strictly rather than bivariantly. The CLI asserts
  at compile time that vcs-git's exported types are _identical_ to core's,
  not merely assignable.
- Both adapter calls take an optional `AbortSignal`. On abort the adapter
  stops its subprocesses, cleans up and rejects. `analyze()` reports any
  failure that happens after the signal fired as `AnalysisAbortedError`,
  with the original error as `cause`.
- If `resolveRevisions` rejects, the adapter has already removed what it
  created. `cleanup()` is idempotent, safe to call concurrently, and may
  reject. `analyze()` reports a cleanup failure via `onDiagnostic` and
  never lets it replace the analysis outcome.
- The adapter types are runtime-only, so they are exempt from the
  `SCHEMA_VERSION` rule, which covers only types reachable from
  `Walkthrough`.

**Why:** the DT-001a review gate found that method bivariance let the
packages drift unnoticed, and that Ctrl-C (which also kills the git child
process) or a failed Windows worktree removal could mask the real outcome
or produce the wrong exit code.
**Date:** 2026-11-21 (DT-001a review gate).

### Small pure helpers are duplicated, not shared

**Decision:** `compareCodePoints` exists in both `@diffthread/vcs-git` and
`@diffthread/core` (`src/util/`), each with its own test. There is no
shared package.
**Why:** vcs-git depends on nothing in DiffThread, which keeps the VCS
boundary a package boundary. A shared package would be a fourth published
package with its own releases, for one 14-line function. Revisit when
several such helpers exist: a dependency-free `@diffthread/shared` holding
only pure helpers (no git, no ts-morph, no core types) is the expected
shape.
**Date:** 2026-11-30 (DT-001c).

### C# as the second language

**Decision:** C# is DiffThread's planned second language, after
TypeScript. M1 stays TypeScript-only; C# support lands in a later
milestone, not yet scheduled. The DT-002 spike measures its feasibility
(Q8) on an internal C# repo before any C# work is planned.
**Why:** the internal target codebases include C# projects alongside the
TypeScript ones, so a TypeScript-only tool leaves part of the team's PRs
unexplained. Naming the second language now means the analyser seam and
data model can be checked against a concrete case rather than a
hypothetical one. Same rules as TypeScript: static analysis only
(Roslyn), deterministic output, unresolvable references become unresolved
edges.
**Date:** 2026-11-30.

### Analysis performance: two full Projects are affordable (roadmap Q3)

**Decision:** M1 loads base and head as two full ts-morph Projects with
package type declarations, and searches references per symbol. No
optimisation work in M1. If it is ever needed, the first candidate is
sharing `node_modules` declarations between the two Projects, which are
over 90% of each.
**Why:** measured by the DT-002 spike on two real repos: base + head load
in 6.8–9.5 s (14.8 s with full checking) under 1 GB; reference search
3–7 ms median per symbol after a one-off 3–5 s warm-up; a 100-symbol PR
projects to 12–21 s end to end. Resolves roadmap open question 3.
**Date:** 2026-12-02 (DT-002).

### Worktree dependencies come from the user's checkout

**Decision:** in both worktrees, a bare package import resolves from the
matching path in the user's checkout, using TypeScript's own resolver and
the project's compiler options, with `typeRoots` remapped to the checkout.
Relative imports and `paths` aliases resolve inside the worktree only. A
resolution that lands in the checkout outside `node_modules` (for example a
workspace package linked into it) is a gap, never analysed, because it is
code from another commit. Known limitation: base is checked against the
checkout's installed package versions, so a PR that changes a dependency
can show a false signature change or hide one. The checkout's installed
packages are therefore an input, like repo identity: the same commits
_and_ the same installed packages give the same output. The checkout path
reaches core through the adapter's `ResolvedRevisions`, so the VCS
boundary holds.
**Why:** a fresh worktree resolves no packages at all (76–1,498
unresolved-import errors on the two repos measured); this rule removes
every one and gives
the same files and errors as loading the checkout itself (DT-002, Q3).
**Date:** 2026-12-02 (DT-002).

### DiffThread never runs package install or restore

**Decision:** DiffThread never runs `npm install`, `dotnet restore` or any
other package install, restore or build command, in the reviewed repo or
in its worktrees. It reuses what the user's checkout already has; when
that is missing, it reports a clear error.
**Why:** install and restore are slow, need network access and
credentials, can run scripts from the repo, and change the user's machine.
A review tool cannot rely on any of that. Extends "Read-only toward the
reviewed repo".
**Date:** 2026-12-02 (DT-002).

### `--project <tsconfig>` is part of M1

**Decision:** `diffthread analyze` takes `--project <path>` to choose the
tsconfig. The path is repo-relative and loaded at the same path in both
worktrees; if it is missing in either, analysis fails with a clear error.
Without the flag, the root `tsconfig.json` is used; if there is none,
analysis fails with a clear error that suggests `--project`. Wherever the
path appears in output it is repo-relative with forward slashes. A PR
spanning several tsconfigs in a monorepo stays out of M1.
**Why:** neither repo measured fits "one root tsconfig": the Angular app's
root config pulls in specs, e2e and conflicting test typings, and the
monorepo has no root tsconfig at all (DT-002, Q4). This settles the
exception the M1 epic left open.
**Date:** 2026-12-02 (DT-002).

### Context depth: incoming depth 2, frontier symbols carry their location

**Decision:** incoming context goes to depth 2 by default (outgoing stays
3), within the per-symbol and total caps DT-004 sets. Every frontier
symbol carries its location: the repo-relative, forward-slash file path
(as in `SymbolId.filePath`) and the 1-based line of its declaration on the
head side (base side for a symbol that only exists in base). It is never
a worktree path, which would differ on every run. This is a new
Walkthrough field: a breaking change with a `SCHEMA_VERSION` bump and a
`docs/data-model.html` update in story 4. This settles the "whether
incoming depth goes to 2" part of "Context graph depth"'s **Open:** line;
cap values remain DT-004's.
**Why:** depth 2 cost ≤ 66 ms on the PRs measured, but added up to 42
callers around a single changed method, so it needs caps. The location
tells an M1 reader exactly where context was cut off, and is what a later
UI (M2) or MCP tool (M4) would expand from (DT-002, Q6).
**Superseded in part:** the total cap applies from the second hop only,
an incoming level-2 symbol is marked frontier without a search, and
symbols left unexpanded by the kind rules are not frontier; the location
is `FrontierEntry.line` with the symbol's `SymbolId`. See "Context
expansion: how the graph grows around a change" (2026-12-11).
**Date:** 2026-12-02 (DT-002).

### C# analyser: Roslyn from static project files

**Decision:** refines "C# as the second language". A C# analyser builds
Roslyn compilations with `AdhocWorkspace` from the project files read
statically (sources, package and framework references, `DefineConstants`,
`LangVersion`, facade assemblies), with no MSBuild evaluation and no
restore. Projects are discovered from `.csproj` files, not the solution
file, and their paths matched case-insensitively. In `SymbolId`, an
overload gets a disambiguating `qualifiedName` (for example its parameter
types) and a partial type gets a deterministic primary file. Both change
what `SymbolId` fields mean, so they are a breaking change with a
`SCHEMA_VERSION` bump and a `docs/data-model.html` update when C# lands.
Feasible; milestone not yet set.
**Why:** on a legacy .NET Framework repo it lost 1 of 101,237 name
references against the build, loaded base and head in under 4 s at 520 MB,
and searched references in 0.4 ms median. MSBuild evaluation would run
repo-defined code on the reviewer's machine (DT-002, Q8). SDK-style C# is
not yet measured.
**Date:** 2026-12-02 (DT-002).

### Angular template discovery is part of M1

**Decision:** M1 links each Angular component's template and style files
through its `@Component` decorator (`templateUrl`, `styleUrls`), never by
file name, and parses templates with Angular's own template parser so
bindings become edges into component members. Template and style hunks
attribute to their component (story 3); template binding edges join the
graph (story 4).

- **Schema:** a template binding edge and a template or style hunk on a
  component are new to the Walkthrough (a new edge kind or attribution
  rule): a breaking change with a `SCHEMA_VERSION` bump and a
  `docs/data-model.html` update in stories 3–4.
- **Gaps:** a component whose template can't be linked (a computed
  `templateUrl`, a missing file) and a template read that doesn't resolve
  to a member become unresolved edges or unclassified changes with a
  reason, never dropped.
- **Locale strings:** not committed here. The spike only showed exact key
  matches on changed template lines; keys used from TypeScript, keys
  shared by several components and unmatched locale hunks need a design,
  which story 3's plan makes or defers.
- **Which compiler:** story 3's plan chooses between the reviewed repo's
  installed `@angular/compiler` and one bundled with DiffThread. The
  installed one runs package code from the reviewed repo's
  `node_modules`, the reason "C# analyser: Roslyn from static project
  files" rejected MSBuild evaluation and "DiffThread never runs package
  install or restore" avoids scripts. Prefer bundling, as with
  TypeScript (ts-morph's own compiler analyses repos on other TypeScript
  versions); a bundled compiler is a new dependency, which needs a Stack
  Reference row in CLAUDE.md and its own entry here.
  **Why:** on the Angular PRs measured, most of the change lived in
  templates and locale files the TypeScript graph cannot see, so a story
  missed what the PR was about. Decorator linking found 125 of 125
  templates; bindings resolved with no real gaps; the missing story
  appeared (DT-002, Q9). File-name matching was rejected as a floating
  heuristic.
  **Superseded in part:** the **Gaps**, **Locale strings** and **Which
  compiler** bullets, see "Angular templates and styles: linked
  resources" (2026-12-06): an unlinkable template or style reference is a
  warning and its files stay `not-in-project` hunks, locale strings are
  deferred, and the compiler is bundled.
  **Date:** 2026-12-02 (DT-002).

### Project loading: chunked, with the program as the authority

**Decision:** each side's Project is created from the parsed tsconfig
options (never the tsconfig path, so ts-morph doesn't parse it a second
time without the checkout-aware host). Its files are then parsed in chunks
of 50: the config's file names, the `types` entries (or the automatic
type packages) and, breadth-first, every TypeScript-extension file they
import or reference. Between chunks the loader yields to the event loop
and checks the abort signal. Then the program and checker are built once.
Base loads fully before head. Lib files are not pre-parsed: ts-morph
serves them from its own in-memory lib folder, and adding them by path
would make them program roots.
ts-morph makes every cached source file a program root, so pre-parsed
dependency files lose their "from an external library" flag,
`project.getSourceFiles()` includes `node_modules`, and the program's file
order follows the walk (deterministic, but it can differ from `tsc`).
Later stages therefore find project files through
`LoadedSide.projectFiles` (inside the worktree, not under `node_modules`,
not lib files) and never through `getSourceFiles()` or
`isFromExternalLibrary()`. The program stays the authority: a dependency
the walk misses (an implicit `tslib` import, a JSX runtime) is parsed
during the program build, which only blocks a little longer.
**Why:** a plain load blocks the event loop for the whole load, so Ctrl-C
can't stop it. On the Angular repo measured, the chunked load gives the
same 1,499 files and the same diagnostics as a plain load, takes about
1.5–1.7 s per side (level with a plain load, warm disk) and never blocks
for more than 0.38 s, including the program and checker build.
**Date:** 2026-12-04 (DT-003a).

### Package resolution: worktree first, inside the checkout root, mode per import

**Decision:** refines "Worktree dependencies come from the user's
checkout". A non-relative specifier from a worktree file is first
resolved in the worktree with every `node_modules` path hidden, so only
`paths`, `baseUrl` and `rootDirs` can match it; a `baseUrl` import of the
repo's own code therefore never resolves to the checkout's copy. A `#` subpath import never goes to the checkout. A specifier matched by a `paths` key whose targets find nothing falls back to the checkout's installed packages, as `tsc` falls back to `node_modules`, so patterns such as `"@angular/*": ["./node_modules/@angular/*"]` or a catch-all `"*"` still resolve packages; it never resolves to the checkout's own source, and when nothing is found it is an unresolved alias. A bare specifier still unresolved is resolved again from
the containing file's path in the checkout; following symlinks, the
result must lie under the checkout's `node_modules`. Every lookup, for
modules, type packages and the tsconfig and its `extends`, sees only the
two checkouts: a path outside them reads as missing, so a package above the
repo or next to the temporary checkouts gives the same result and warning
as one that is not installed. A symlink that leads outside the repo is
unresolved with its own warning. The resolution mode is
derived per import from the containing file's format and the import's
own syntax, as `tsc` 5.9 derives it, because ts-morph's resolution hook
gets no mode and would otherwise resolve ESM imports with `require`
conditions under `node16`/`nodenext`. This is not only a
`node16`/`nodenext` matter: since TypeScript 5.9 every file under
`node_modules` has a format under every module resolution, and under
`bundler` an `import x = require()` gets `require` conditions. Under a
`node16`-family `module` the file's format decides; under any other
`module` (such as `esnext` with `bundler`) a file is CommonJS only when
it is `.cjs`/`.cts` or its nearest `package.json` says
`"type": "commonjs"`, and then every import in it uses `require` unless
it carries a `resolution-mode` attribute or is an `import()` call under
`"module": "preserve"`; otherwise import syntax decides. DiffThread reads
that nearest `package.json` itself, as leniently as TypeScript does
(comments and trailing commas allowed), inside the two checkouts, the same way in the pre-program walk and in the program's
resolution hook, so an import resolves the same way in both (one
exception under Known limits). A name with no
import node (a module augmentation, a JSDoc `@import`, a
`/// <reference types>`) uses the file's default mode as
`tsc` 5.9 computes it, never its raw format, in the walk and in the
program alike; automatic type packages (`types` or every `@types`) get
no mode, as in `tsc`. Known limits: the hook gets import names, not import nodes, so when one file imports the same specifier in two modes (`import x = require('dual')` and `import('dual')`), both use the mode of the first import in the file; and TypeScript hands the type-reference hook bare names, so a `resolution-mode` attribute on a `/// <reference types>` is honoured in the walk but not in the program. The tsconfig itself is parsed through a host that
serves the worktree's `node_modules` paths from the checkout, so an
`extends` package config works; `typeRoots` under `node_modules` map to
the checkout and, when unset, default to every `node_modules/@types`
from the config's directory up to the checkout root.
**Why:** sending every bare specifier to the checkout would analyse the
checkout's copy of `baseUrl` imports (common in Angular) instead of the
commit's; resolving above the repo would make the output depend on the
machine; and a dual ESM/CommonJS package got the wrong types without the
per-import mode (shown on the `package-import` fixture).
**Date:** 2026-12-04 (DT-003a).

### Missing packages: when analysis stops, when it warns

**Decision:** after each side's program is built, an unresolved import
that the checker resolves anyway through an exact ambient module (`declare module 'virtual-mod'`) is not a gap. A pattern ambient module (`declare module '*'`, `'@company/*'`) never clears a missing package, so a catch-all declaration can't hide one or the install error. If an import an install could fix remains (a
package, a tsconfig `types` package, a Node built-in without
`@types/node`, a package found only above the repo) and no `node_modules`
directory exists from the tsconfig's directory up to the checkout root,
analysis stops with "dependencies are not installed in your checkout",
listing the first five packages in code-point order. A missing `extends`
package gives the same error then, or names the package when other
packages are installed. Otherwise every gap becomes one entry in
`metadata.warnings`, per package name (not deep path) and reason, with
the sides it occurs on, sorted by code point. Unresolved `paths` aliases
and `#` subpath imports get their own wording and never trigger the
install error, because installing wouldn't fix them. `metadata.project`
records the tsconfig analysed, repo-relative with forward slashes; both
`project` is a new required field, so `SCHEMA_VERSION` goes to `0.3.0` (pre-1.0: a breaking change bumps the minor).
**Why:** a checkout with no packages installed would produce a
walkthrough full of false gaps, so stopping is more honest; a single
unresolved package in an installed checkout is a real, reportable gap,
not a reason to stop. Yarn Plug'n'Play repos have no `node_modules`, so
they land on the install error (TypeScript can't resolve PnP).
**Date:** 2026-12-04 (DT-003a).

### Bundled TypeScript: 5.9 through ts-morph 27

**Decision:** DiffThread reads every repository with the TypeScript
bundled in ts-morph: 5.9.2, through `ts-morph` `^27.0.2` (was 5.5.2
through ts-morph 23). The range is kept, not pinned, so patch releases
come in for free; the resolved ts-morph release is therefore part of the
input, like the installed packages: the same commits, packages and
ts-morph release give the same output. Known limit: a repository on a
much older or newer TypeScript is read with 5.9, so a tsconfig option
newer than 5.9 stops the run with "could not be read", and resolution or
parsing can differ from the repository's own compiler. Reading such
repositories with a matching compiler is a later add-on (ROADMAP.md).
Forced change: `ts.getModeForUsageLocation` now takes a full
`SourceFile` and, under `bundler`, reads its `fileName`, so passing only
`{ impliedNodeFormat }` crashed. DiffThread passes a copy of the real
file whose format is set only under a `node16`-family `module`, so
TypeScript never reads its internal `package.json` scope, and applies
the `"type": "commonjs"` rule itself (see "Package resolution"). The
legacy `resolveModuleNames`/`resolveTypeReferenceDirectives` hooks are
unchanged in ts-morph 27 and TypeScript 5.9 still calls them. No existing
test expectation changed.
**Why:** the reviewed repositories use TypeScript 5.9; on 5.5,
5.6–5.9 tsconfig options were config errors. ts-morph 28 (TypeScript
6.0) was rejected for now: 6.0 changes defaults that 5.9 repositories
rely on (`types` defaults to `[]`, `target`, `module` and
`moduleResolution` default to the latest standard and `bundler`, and
`baseUrl` and `moduleResolution: node10` are deprecation errors).
Measured on the same machine, old and new runs alternating: repo A
(`backend/tsconfig.json`) 4.6 s → 5.0 s (+9%), repo B
(`tsconfig.app.json`) 4.6 s → 4.8 s (+4%) (medians of
three warm runs), with the same files and no warnings before or after.
The extra time is TypeScript 5.9's own: in an earlier run, the old
resolution code on 5.9 took the same time.
**Date:** 2026-12-05 (DT-009).

### Language analysis: each language's compiler API, not LSP

**Decision:** each language is analysed in-process through its own
compiler API: ts-morph for TypeScript, Roslyn for C# (see "C# analyser:
Roslyn from static project files"). DiffThread does not drive language
servers over the Language Server Protocol (LSP) for analysis. A future
language with no usable compiler API may be reconsidered for LSP, and
its call hierarchy requests, in a spike then.
**Why:** LSP answers one cursor-sized question at a time from a separate
process whose results depend on what it has indexed so far, which makes
deterministic output hard to guarantee. When it can't resolve a
reference it returns nothing, where the analysis must record an
unresolved edge with a reason. Quality also varies by server, so a
shared protocol would not save the per-language work. The compiler APIs
see the whole program for base and head at once. The LSP advantage of
matching the analysed repo's own language version can be had by loading
a compiler that matches the repo's version (see "Bundled TypeScript: 5.9
through ts-morph 27"), never the repo's installed one.
**Date:** 2026-12-05.

### Planning lives in GitHub Issues

**Decision:** designs, epics, tickets and plans are GitHub issues on the
`Stones-Projects` "DiffThread" Project board, managed through the
dev-workflow plugin's GitHub tracker mode. Titles keep the project IDs
(`[DT-012] …`, `[EP-001] Epic: …`), a plan is a sub-issue of its ticket,
and a ticket a sub-issue of its epic. Type and priority are labels, and
status is the issue's open or closed state plus the board's Status
column, with the body's `**Status:**` line kept in step. The `.ai/`
folder holds only the local, gitignored scratch folder. This replaces the
earlier plan to copy planning into a Trello board before going public.
**Why:** issues, PRs and the board sit in one place, a PR closes its
ticket and plan when it merges, and the planning becomes visible to
contributors once the repo is public, without anyone needing the repo
checked out. The plugin's GitHub mode does the bookkeeping. The stages
are unchanged, but a ticket now closes when its PR merges rather than in
a final commit, and the close-out after the merge commits nothing.
**Date:** 2026-12-05.

### Symbol mapping: what is a symbol, and the naming rule

**Decision:** `mapHunksToSymbols` gives every changed line exactly one
owner, purely from each side's parsed source (no type checker). This
finalises the M1 epic's proposed default "Anonymous callbacks".

- **Symbols** are every module-level declaration, exported or not
  (function, class, interface, type alias, enum, variable), namespace
  members, and class members (methods, the constructor, a get/set pair as
  one symbol, and properties, kind `property`). Locals inside function
  bodies, nested functions, class expressions, object-literal members and
  interface, type-literal and enum members are never symbols.
- **Names** (`SymbolId.qualifiedName`): the declared name, qualified by
  enclosing namespaces and class (`A.B.f`, `'module-name'.f`, `global.f`,
  `Class.member`, and `Class.static.member` for a static member so it never
  merges with an instance member of the same name). `default` for an unnamed default export or
  `export default <expression>`; `export=` for `export = <expression>`;
  `constructor`; private names keep their
  `#`; computed names are `[expression]` as written. Declarations sharing a
  name in one file (overloads, an accessor pair, `class Foo` +
  `interface Foo`) are one symbol with one span per declaration; its kind
  is its first declaration's.
- **Variables:** a declarator with an identifier name is a symbol, kind
  `function` when its initializer is directly an arrow function or
  function expression, otherwise `variable` (a wrapper call such as
  `wrap(async () => …)` stays `variable`: the declaration form decides,
  never a guess at what a call returns). The same rule gives the kind of
  `default` and `export=` for an exported expression. A single declarator spans its
  whole statement, JSDoc included.
- **Spans** run from a declaration's JSDoc and decorators to its last
  token, extended over a comment that ends its last line
  (`const TIMEOUT_MS = 5000; // 5s`) or starts its first
  (`/* istanbul ignore next */ export function f() {`), so the line goes
  to the symbol and an edit to that comment is a real change. A
  declarator other than the last also takes its comma. Other comments
  outside a declaration are not part of it.
- **Loose top-level logic** (`router.get(...)`, `bootstrapApplication(...)`,
  destructuring declarations, namespace braces) belongs to one `<module>`
  symbol per file, kind `module`, with an empty signature. It exists on a
  side only when that file has loose statements or a top-level line shared
  by two symbols (see Line ownership), so a file's first top-level call is
  `<module>` `added`. Imports, re-exports
  (`export { … } from`, `export *`, `export default name`, `export = name`),
  triple-slash directives and stray top-level comments and blank lines are
  `outside-declarations`; files outside the program (including `.json`
  program files) are `not-in-project`. A diff path matches a program file
  by exact case, so a file the program reached only through a wrongly
  cased import is `not-in-project` on every platform, not only where the
  file system is case-sensitive. Both are returned as unattributed
  hunks with that reason, never dropped.
- **Line ownership:** a removed line is looked up in base, an added line in
  head, with lines counted as git counts them (split on `\n` only, never
  TypeScript's line map, which also breaks at a lone `\r`, U+2028 and
  U+2029). Its owner is the smallest symbol whose span holds all of the
  line's text; a line that only partly overlaps symbols (two top-level
  declarations on one line, `export const A = 1, B = 2;`) goes to
  `<module>`, which takes that line as one of its spans.
- **Slicing:** a hunk whose changed lines have several owners is split into
  one slice per run of lines with the same owner, so each changed line
  lands in exactly one place. Context between two owners goes to the one
  whose span contains it (head side first), or to neither; leading and
  trailing context stay with the first and last slice. A hunk with one
  owner is kept exactly as the diff gave it.
- **Identity** is the head-side path (base-side for a deleted file) plus
  the name, so a renamed file's symbol stays one symbol and records
  `oldFilePath`. Only in head → `added`, only in base → `removed`; present
  on both sides → `modified` or `signature-changed`, even when only one side
  has changed lines in it.

**Known limits:** a symbol rename (`foo` → `bar`) is `removed` + `added`. A
file that is a project file on one side only (moved across the tsconfig's
`include`) gives `added` or `removed` symbols although its text exists on
the other side. A changed line shared by several top-level symbols is
reported under `<module>`, not under each of them. A keyword change in a
statement with several declarators (`let a = 1,` then `b = 2;` becoming
`var`) is reported under the first declarator only, as `signature-changed`:
the later ones own no changed line.
**Why:** on real PRs (DT-002, B1) a lot of logic lives in callbacks and
module-level wiring; sending it to the mechanical bucket would mislabel
logic, and a per-statement synthetic name would move with the lines (a
floating heuristic). Slicing keeps "every hunk in exactly one place" true
without duplicating a hunk across symbols.
**Superseded in part:** template and style files a component links are
no longer `not-in-project`; they belong to that component, see "Angular
templates and styles: linked resources" (2026-12-06).
**Superseded in part:** a changed blank line no longer starts a slice of
its own, and stray top-level blank lines are rarely
`outside-declarations`: blank lines go with the code they touch before a
hunk is checked for a single owner, and a slice of only blank lines also
shows the nearest unchanged code, which its neighbouring slice keeps too,
see "Blank lines go with the code they touch" (2026-12-17).
**Superseded in part:** the known limits on a line shared by several
symbols and on a keyword change above several declarators: the line still
has one owner, but every symbol that changed is named, see
"Symbols with no changed line of their own" (DT-013,
2026-12-19).
**Date:** 2026-12-06 (DT-003b).

### Signatures are printed declaration syntax

**Decision:** a symbol's signature is its declaration printed by
TypeScript's printer (comments removed, LF line breaks) with the body or
initializer removed, its declarations joined in source order; never a
checker-printed type. This finalises the M1 epic's proposed default
"Signature comparison". Functions, methods, constructors and accessors keep
modifiers, decorators, type parameters, parameters as written (default
values included) and the written return type; a variable or property keeps
its keyword or modifiers, name, `?`/`!` and type annotation, and an arrow or
function-expression initializer keeps its head; a class keeps its
modifiers, decorators, name, type parameters, heritage clauses and index
signatures (members are their own symbols); interfaces, type aliases and
enums are printed whole; `<module>` is empty. Before printing, object
literals, array literals and blocks are laid out one fixed way (always
multi-line, no trailing comma), because the printer otherwise keeps their
source line breaks and a re-wrapped decorator such as `@Component({…})`
would read as a signature change. Destructuring patterns in parameters
lose a trailing comma the same way, so a re-wrapped `({ a, b }: P)` is not
a signature change.
**Known limits:** a change of an inferred (unannotated) return type is not a
signature change; reordering a union as written is one. Every declaration
is printed from the parsed tree, never copied from source text, so quote
style is not compared (strings print with double quotes) and line breaks
inside a template literal read as `\n`, as JavaScript reads them.
**Why:** TypeScript 5.9 prints a union's members in checker-creation order,
which flips after a body-only change (shown by the `union-order` fixture),
so comparing checker types would report false signature changes.
**Date:** 2026-12-06 (DT-003b).

### Formatting-only is decided per symbol on its own tokens

**Decision:** a symbol is formatting-only when its own tokens are equal on
both sides: the leaf tokens of the parsed tree inside its spans, minus
nested symbols' spans, interleaved with its comments (each comment's
whitespace runs collapsed to one space). Only whitespace and line breaks
between tokens may differ; quote style, semicolons, trailing commas and
comment text are real changes, and so is whitespace inside a template
literal or JSX text. Whitespace-only JSX text between elements is
indentation, not a token. `\r\n` reads as `\n` inside tokens and comments,
so CRLF and LF versions of the same content classify identically. A symbol
goes to `formattingOnly` only if every symbol whose span touches one of its
changed lines also has equal own tokens, so a shared line
(`}  export function g() {`) or a one-line class can't hide a real change.
Nothing in a file is formatting-only when the symbols present on both
sides appear in a different source order, because moving a statement past
a declaration, or swapping two class fields, changes what runs while every
symbol's own tokens stay equal. Each token also records the kind of its
parent node, so a line break that moves an inserted semicolon (`return`
with its value on the next line, `a++` becoming `a` then `++b`) is a real
change: reformatting never changes the parse tree, and this does. Tokens
come from the parsed tree, never a regex over diff lines.
**Why:** DT-006 buckets formatting-only changes as mechanical; deciding
per symbol keeps a real change in the same hunk visible, and reading
tokens from the tree means template literals, regexes and JSX text keep
their full text.
**Superseded in part:** equal own tokens are no longer enough: every symbol
compared must also have an equal printed signature, and the owner of the
changed line must hold the same symbols on both sides, see
"Symbols with no changed line of their own" (DT-013,
2026-12-19).
**Date:** 2026-12-06 (DT-003b).

### Angular templates and styles: linked resources

**Decision:** `mapHunksToSymbols` attributes a changed template or style
file to the component that links it through `@Component`, from syntax
alone: no type checker, no Angular compiler, and the template text is
never read.

- **Two layers:** `angular-resource-links` is the only Angular-specific
  file. It reads one side's links (owning class, role `template` or
  `styles`, path) and the references it could not link.
  `resource-owners` and `resource-changes` know no framework: they turn
  links into owners and hunks into changes, so another framework only adds
  its own reader to the mapper's list of readers.
- **Linking:** top-level classes in the program's script files (an
  unnamed `export default class` is named `default`, as in the symbol
  index), decorated with a call to `Component` imported from
  `@angular/core` (named, aliased or namespace import). `templateUrl`,
  `styleUrl` and each `styleUrls` element must be a string or
  no-substitution template literal, read through parentheses, `as`,
  `satisfies` and `!`; a repeated property links only its last value, as
  JavaScript reads it. The path is joined to the class file's directory
  with POSIX rules and must be a file inside the repository, found by
  exact case in that side's checkout, and not a script file.
- **Owners and names:** a file one class links is `Class.<template>` or
  `Class.<styles>` (kind `template` or `styles`) in the class's head-side
  file. A file several classes link in one role is its own symbol,
  `<template>` or `<styles>`, in that file; the mapper's `resourceOwners`
  lists the classes that use it (head's, or base's for a removed symbol,
  by head-side path then name). A file linked in both roles has no owner
  and gives a warning.
- **Ownership:** every changed line of a linked file belongs to that
  side's owner (removed lines base's, added lines head's) and is sliced as
  TypeScript hunks are. Added, removed or modified follows which sides
  give the symbol; the signature is empty. When a class links the file on
  both sides but the owner differs (one user becomes several, or several
  become one), the whole edit belongs to head's owner as `modified`, so an
  edit is not split by a change in who else uses the file; a file that
  moves to a class that didn't link it before still splits.
- **Gaps:** a reference that can't be linked is a warning in
  `metadata.warnings` naming the class file (head-side path), class,
  property, value (on one line, cut to 80 characters) and reason,
  labelled with its sides. A spread in the options is a gap, since it can
  set or replace links; the literal properties beside it still link. A
  folder that can't be listed for a reason other than being missing gives
  its error code, not "not found". A linked file renamed to or from a
  script file warns that its lines on the template side are not
  attributed. When the diff
  changes any file that is not a script file, every component in the
  program is read, not only changed ones; when it changes only script
  files, no links are read and no such warning is given, so large
  repos don't pay for reading every class on every run. The file it
  would have linked stays a `not-in-project` hunk.
- **Locale strings:** deferred. Locale files stay `not-in-project` hunks,
  never dropped; a follow-up comes after DT-008.
- **Which compiler:** when template bindings are parsed (DT-004), Angular's
  compiler is bundled with DiffThread, never loaded from the reviewed
  repo's `node_modules`. The package and its CLAUDE.md Stack Reference row
  land with DT-004.

**Known limits:** an inline `template:` or `styles:` stays with the class,
whose printed signature includes its decorator, so an edit there is
`signature-changed`. Template and style changes are never formatting-only,
so a re-indented template reads as a real change. Only `Component`
imported directly from `@angular/core` links: one re-exported through a
local barrel links nothing and warns nothing. A path held in a constant
(`templateUrl: TEMPLATE`), which Angular accepts, warns once per such
component; narrow the warning scope if DT-008 shows noise. A linked file
is looked for in the side's checkout, so two cases can link on one OS and
warn "not found" on another: files whose names differ only by case (a
case-insensitive checkout keeps one of them) and symlinks (checked out as
plain files where git has symlinks off). The checkout alone can't show
either, and git stays out of the stage. Names are compared in Unicode NFC,
so a name stored decomposed (older macOS disks) still links.
**Why:** on the Angular PRs measured, most of the change lived in
templates (DT-002); the decorator names the owner exactly, where a file
name would be a guess. Keeping Angular's rules in one reader keeps the
mapper generic.
**Superseded in part:** links are now read on every run, not only when
the diff changes a file that is not a script file, so script-only diffs
also get no-longer-linkable warnings; the template text is now read and
parsed; and Angular-specific code is two files, not one
(`angular-template-bindings` beside `angular-resource-links`). See
"Bundled Angular compiler" and "Angular template edges" (2026-12-12).
**Date:** 2026-12-06 (DT-003c).

### Change graph edges: what is repo code, and how a target is classified

**Decision:** `buildChangeGraph` walks each changed symbol's declaration on
head (base for a removed symbol) and gives it outgoing edges: calls, `new`
and tagged templates are `call` (`new X()` targets `X.constructor` when the
class declares one, else `X`); type references and heritage-clause entries
(`extends`, `implements`) are `type-usage`; an identifier used as a value is
a `reference`, only when it resolves to a function, method, class or
module-level variable (so `a.x` on an interface and `this.logger`, a
constructor parameter property, give none). Parameters, locals and type
parameters are never targets, and an edge to the symbol itself (including
direct recursion) is dropped. A class is walked only through its decorators,
heritage clauses, type parameters and `static {}` blocks, since its members are their own
symbols; `<module>` through its loose statements, skipping any nested
indexed declaration, and through every node on a line it owns because the
line is shared by several declarations (`export const A = 1, B = f();`),
nested declarations included, so a call on such a line is never lost. Calling a
function, arrow or class written in place (`(async () => {...})()`,
`new (class {})()`) gives no edge: its body is walked as part of the
symbol. A heritage entry that is not a name (`extends mixin(Base, X)`)
gives no `type-usage` edge; the call inside it gets its own.

- **External: no edge at all.** A target declared in a default lib file,
  under `node_modules`, or in any file outside the side's checkout gives no
  edge, resolved or unresolved: a package call is the package's concern, not
  a gap in the review. Any other file is **repo code**, even one outside the
  tsconfig's program files (reached through an import), and gets a resolved
  edge named by the symbol mapping rule. A target walked on base is given its
  head path when its file was renamed; a deleted file keeps its base path.
- **Merged declarations: repo first.** A target symbol with a value
  declaration uses it. Otherwise, if any of its declarations is repo code,
  the target is the first of those by repo-relative path, then position;
  so a repo augmentation of a package or lib type (`NodeJS.ProcessEnv`,
  `Window`) links to the repo's declaration. Only when none is repo code is
  it external. Never chosen by absolute path, which differs between the
  temp worktree, the user's checkout and the lib folder on each machine.
- **Union receivers: every member.** A call on a value whose type is a
  union (`shape.draw()` with `shape: Circle | Square`), where the method has
  no single declaration, gets one edge per repo declaration it may run
  (`Circle.draw` and `Square.draw`), each classified on its own (an
  interface member among them is unresolved). Picking one would be a guess.
  A receiver that is one type or `undefined` (`maybe?.draw()`) has one
  declaration and one edge.
- **Classification order**, first match wins:
  1. an import whose module specifier resolves to no file is
     `unresolved-import` (relative, bare or `paths` alias); one that resolves
     into a package whose named re-export chain (`export { x } from`), followed
     one alias hop at a time, reaches a module that doesn't resolve is
     `dependency-import-unresolved`. This also covers a package re-exporting a
     linked workspace package outside `node_modules`. "Resolves to no file"
     is the loader's own answer, not the checker's: an untyped JavaScript
     package (no `.d.ts`, no `@types`) resolves to its `.js` file, which
     the checker gives no symbol, and a call into it is external, no edge;
  2. element access with a non-literal key is `dynamic-property-access`;
  3. an `any`-typed callee (including an import typed by a catch-all
     `declare module '*'`) is `any-typed`, unless the call chain starts at
     an external declaration (`lib.doThing()` with `lib` a package's `any`
     export, `JSON.parse(text).foo()`): that `any` is the package's, so no
     edge; no symbol or no declaration is `no-symbol`;
  4. external, as above: no edge. This comes before the member checks
     because lib methods such as `Array.map` are interface members;
  5. a call through a parameter is `callback-parameter`, or
     `injection-token` when the parameter is a constructor parameter
     decorated with `@Inject(token)`. A call through a local variable or
     destructured local (`const handler = map.get(k); handler()`,
     `for (const cb of listeners) cb()`) is `local-variable`, unless the
     local is a function or arrow written in place, whose body is already
     part of the walked symbol. A call through a class property declared
     with a function type and no initializer (`onChange!: (v: T) => void`,
     set from outside) is `callback-property`;
  6. an interface or type-literal member is `interface-member`; an abstract
     member is `abstract-member`;
  7. a call on a token-injected constructor parameter (`this.audit.write()`)
     is `injection-token`, and so is a call on a property initialised with
     `inject(token)` whose argument is not a class (`inject(MyService)`
     resolves to `MyService` as usual);
  8. otherwise a resolved edge to the repo symbol.
- **Hints:** `toHint` is the target's source text with call arguments
  collapsed and whitespace runs collapsed to one space
  (`this.logger.log(...)`), so a CRLF checkout gives the same text.
- **Order:** edges are de-duplicated (resolved by `from`, `to` and kind;
  unresolved by `from`, hint, kind and reason) and sorted by `from`, then
  resolved before unresolved, then `to` or hint, then kind, then reason, by
  code point.

**Known limits:** `export *` from a module that doesn't resolve can't be
followed, so a name imported through it is `no-symbol`, not
`dependency-import-unresolved`. The `@Inject` and `inject()` checks are
syntactic: any decorator call named `Inject` (bare or `ns.Inject`) with an
argument, which also matches NestJS, and any call named `inject`; a renamed
import (`import { Inject as I }`) is not recognised.
**Why:** the epic decided interface, abstract and token-injected calls are
unresolved and package calls are excluded; checking imports first means a
broken import is never misreported as a missing symbol, and checking
external before members keeps lib methods out of `unresolvedEdges`. The
loader already resolves modules through the checkout-aware host, so the
checker's "this import doesn't resolve" always matches the loader's.
**Superseded in part:** `super(...)` is a `call` to the base class's
constructor when it declares one, else to the base class, as `new` is, so
a changed constructor's subclass callers are found from both ends (DT-004b,
2026-12-11).
**Superseded in part:** a class's walk also gives `reference` edges to its
own template and styles symbols and edges from its inline template's
bindings, and a template or styles symbol is walked through its links and
bindings; see "Angular template edges" (DT-004c, 2026-12-12).
**Superseded in part:** a test file is external too: no edge goes into
one; see "Test files are outside the graph" (DT-006, 2026-12-13).
**Superseded in part:** a `reference` also goes to an enum and to a class
property or accessor that is a symbol of its own, read or written, through
every class of a union receiver; a run-time key on an instance of a repo
class is a `dynamic-property-access` reference; and a callee inside
parentheses or before `!` gives only its call edge. See "Uses of
properties, accessors and enums" (DT-015, 2026-12-15).
**Superseded in part:** a class that declares no constructor also gets a
`call` edge, at its `extends` entry, to the nearest constructor declared up
its chain, so `new (class extends X {})()` now gives that edge from the
symbol holding it; `super(...)` follows its base's type (a mixin, a
variable, parentheses), links to a base class without a constructor with
no `abstract-member` gap, and through a parameter is `callback-parameter`;
see "Inherited constructors: the class links to the constructor it runs" (DT-016, 2026-12-20).
**Superseded in part:** a dotted name is judged where the whole name sits:
`extends ns.Base` gives only its `type-usage`, and `typeof ns.Base` and
`make<string>` give a `reference`. See "Uses: where each link and gap
sits" (DT-021, 2026-12-20).
**Date:** 2026-12-10 (DT-004a).

### Step type info: annotations as written

**Decision:** `Step.inputTypes`, `outputTypes` and `hasChangedTypes` stay
in the Walkthrough, as the DT-004 ticket says; the data-model diagram's
earlier plan to replace them with `changedTypes: SymbolId[]` is dropped.
"Type names" are the declaration's own annotations printed as declaration
syntax (the printer of "Signatures are printed declaration syntax"), never
a checker-printed type, so `Promise<Point>` is one entry; each entry is on
one line, whitespace runs collapsed (`{ name: string; size: number; }`). `inputTypes` are
the annotated parameters in order, skipping `this` and unannotated ones,
without `?` or `...`; `outputTypes` is the return annotation, or a property's
or variable's type annotation (plus an arrow or function initializer's own
annotations). Overloads contribute their signatures in source order, not
the implementation; lists from several signatures are de-duplicated,
keeping the first. A get/set pair gives the getter's return and the
setter's parameter; a class gives its constructor parameters, including
parameter properties, and no output. `hasChangedTypes` is true when any
type reference in those annotations, nested type arguments included,
resolves to a symbol in `changes` (formatting-only changes don't count); a
removed symbol's types resolve on base. `buildChangeGraph` returns one
entry per change for DT-005 to copy into its `Step`.
**Known limits:** an unannotated parameter or an inferred return type gives
no entry.
**Why:** the reader of a step wants the types as the author wrote them;
checker-printed types flip with unrelated edits (see "Signatures are
printed declaration syntax").
**Date:** 2026-12-10 (DT-004a).

### Context expansion: how the graph grows around a change

**Decision:** `buildChangeGraph` loads unchanged context breadth-first from
the changed symbols, level by level: level 1 (outgoing and incoming
together), then 2, then 3. Outgoing hops walk a symbol's declaration as
"Change graph edges" describes; incoming hops search for callers (see
"Caller search: the reference search proposes, the walk decides").

- **Pure chains.** An out-chain follows only outgoing edges and an
  in-chain only incoming ones. A symbol reached in one direction expands
  only in that direction; reached both ways, it has both distances
  (`outgoingDistance`, `incomingDistance`: the level at which the
  expansion first loaded it in that direction) and expands both ways. A
  distance is how the symbol was loaded, not its shortest path in the
  final graph: a caller cut by the caller cap but loaded another way keeps
  its edge to the changed symbol without an incoming distance of 1. Changed symbols reached through context
  are not context and are not seeded again; the edges through the context
  symbol are kept (A → B → C).
- **Kinds.** Outgoing hops expand through `call` and `reference` edges; a
  `type-usage` target is loaded at that hop but not expanded. Incoming hop
  1 takes callers of every kind (so the users of a changed type are
  found); only a caller reached by `call` or `reference` is searched for
  its own callers. Whether a symbol expands in a direction is decided from
  all its arrivals at the level where it first arrives in that direction,
  never by arrival order.
- **Order.** Within a level, new symbols are admitted in `symbolIdToKey`
  order, by code point, so the caps cut the same symbols on every run.
- **Caller cap.** Per searched symbol, on its unchanged callers only
  (changed callers are always kept): callers are distinct enclosing
  symbols, and the first `CALLER_CAP` by key are loaded. A caller cut by
  the cap but loaded another way (an out-chain symbol that also calls it)
  keeps its edge. `hiddenCallers` counts the callers past the cap
  that end up with no edge (a caller within the cap that the total cap
  dropped is not counted: the symbol gets `total-cap` for it instead), and the symbol gets a `caller-cap` frontier entry when that
  count is above 0. A removed and an added change with the same `SymbolId`
  are searched on both sides as one unit: their callers merge by key, with
  one cap and one frontier entry.
- **Total cap.** Counts context symbols. Level 1 is always admitted in
  full, even past the cap, so a changed symbol never loses a direct edge;
  from level 2, once the count reaches `TOTAL_CAP`, new symbols are not
  admitted, no edge to them is emitted, and each symbol that proposed one
  gets a `total-cap` frontier entry. Once level 1 alone has reached the
  cap, the incoming level-1 symbols that would expand are not searched and
  get `total-cap`, since every caller found would be dropped.
- **Depth limit.** An outgoing level-3 symbol that would expand is walked:
  if it has a resolved target that is neither changed nor loaded, it gets
  `depth-limit`. An incoming level-2 symbol that would expand gets
  `depth-limit` without a search (a search only to decide would cost one
  per symbol), unless it can't be searched (`<module>`, setter-only
  accessors), since it would have no callers to show.
- **Frontier.** "Every symbol whose neighbours weren't loaded" means the
  symbols cut by a limit: the three reasons above, on changed and context
  symbols alike. Symbols left unexpanded by the kind rules (`type-usage`
  targets, level-1 callers reached only by `type-usage`) are not frontier:
  their neighbours are out of scope by rule, not cut.
- **Edges emitted.** An outgoing edge from a walked symbol (changed, or a
  context symbol on an out-chain, levels 0–3) to a changed or loaded
  symbol, and an incoming edge from a caller that is changed or loaded to
  the searched symbol. Nothing else, so the result depends only on the
  loaded set, never on processing order. `ChangeGraph.edges` holds the
  edges with a changed end; `context.edges` those with two unchanged ends.
- **Line.** A context or frontier symbol's `line` is the 1-based line of
  its earliest declaration (`getStart`: leading comments skipped,
  decorators included), on head, or base for a symbol only in base,
  counted as git counts lines (`\n` only). `<module>` is line 1.
- **Sort orders.** `context.symbols` and `context.frontier` by
  `symbolIdToKey`, by code point; a frontier entry's `reasons` by code
  point; edges as in "Change graph edges".
- **Abort.** The expansion yields to the event loop before every walk and
  search, and between the candidate walks of one search, and checks the
  signal each time and once more when it ends.

**Why:** levels and key order make the caps cut the same symbols on every
run, whatever order the checker or the file system returns things in.
Pure chains and expanding kinds keep the context about what the change
calls and what calls it, not everything that shares a type with it.
**Superseded in part:** the **Line** of a template or styles symbol linked
by one class is that class's line in the class file, and of one shared by
several classes line 1 of the shared file; see "Angular template edges"
(DT-004c, 2026-12-12).
**Superseded in part:** a setter-only accessor is searched like any other
member, since writes link to it, so it can get `depth-limit`; see "Uses of
properties, accessors and enums" (DT-015, 2026-12-15).
**Superseded in part:** the **Frontier** also gives `depth-limit` to an
unchanged symbol loaded on the incoming side that has a `call` or
`reference` edge to a searched symbol, was never searched, can be searched
and has no frontier entry yet, such as a subclass past the caller cap
loaded because it extends a shown one (user decision 2A, 2026-12-20);
see "Inherited constructors: the class links to the constructor it runs" (DT-016, 2026-12-20).
**Date:** 2026-12-11 (DT-004b).

### Caller search: the reference search proposes, the walk decides

**Decision:** a symbol's callers come from the language service's
`findReferences`, run on the side the symbol is walked on (base for a
removed symbol, head otherwise). The service is created lazily, on the
first search on a side, from the side's own Project, so it shares the
checkout module resolution and the parsed files. Every reference in every
returned group is a candidate, except those in external files (as in
"Change graph edges"), inside import or export declarations, or in
`export default name` / `export = name`. A candidate is mapped to a node in
the side's own program by file name and position, then to its enclosing
symbol by the symbol mapping rule; checkers are never compared. Each
candidate is then walked as a changed symbol would be, and it is a caller
only if that walk gives a resolved edge to the searched symbol, with that
edge's kind.

- **Search positions:** the declaration's name (a computed name's
  expression); a constructor at its `constructor` keyword, which finds
  `new X()` and `super(...)`; an unnamed default export at its `default`
  keyword; `export =` at its `export` keyword. For a symbol with several
  declarations, the first in source order.
- **Not searched:** `<module>` (nothing calls it), template and style
  symbols, and setter-only accessors. Every class property and getter is
  searched, whatever its initialiser, since calling one gives a `call`
  edge (`onSave = debounce(...)`, `save = this.save.bind(this)`, a getter
  that returns a function); a plain data property costs a search that finds
  no caller.
- **Identity:** a caller found in base that also exists in head is the
  head symbol (head path, head line), and its own searches and walks run
  on head. Each side remembers where it located a symbol, so a symbol
  found on base under its head path (a renamed file) is found again there.
  A removed symbol's callers are found on base, so a changed caller's
  edge to it is its base-side edge, even when head no longer calls it.
- **Candidate order:** candidates are walked in `symbolIdToKey` order, not
  in the order `findReferences` returns them, so the checker answers the
  same queries in the same order on every run.
- **One base symbol per head key:** a symbol found on base is cached
  under its head-path key, which relies on a renamed file's new path never
  also existing in base. That holds while the diff is made without
  rewrite-breaking (git's `-B`); turning that on first needs this lookup
  made independent of processing order.

**Why:** a probe on TypeScript 5.9 showed `findReferences` files every use
in an importing file under that file's import alias, and uses through a
base class or interface under that member's group, so filtering groups by
their definition drops nearly every caller in another file. Letting the
walk decide means an edge is classified by one code path whichever end
finds it: `new X()` → `X.constructor`, union receivers, interface members
(which stay unresolved edges from the caller's side, never resolved
incoming edges), and the reference-target rules all behave the same.
**Known limits:** reading a class property, an accessor or an enum member
gives no edge, so only code that calls a property or getter is found as
its caller, and the signature-change flag can't reach code that only
reads a changed property. A type used in a class's
index signature maps to the class, whose walk skips index signatures, so
it gives no incoming edge. `new Y()` for a subclass `Y` that declares no
constructor links to `Y`, not to the base constructor, so a constructor
search finds `super(...)` calls but not those sites.
**Superseded in part:** a template or styles symbol linked by one class is
searched, and its caller is that class; a class member's callers also come
from its class's templates and inline template, and a class's from the
shared files that list it; see "Angular template edges" (DT-004c,
2026-12-12).
**Superseded in part:** a reference in a test file is never a candidate,
since test files are external; see "Test files are outside the graph"
(DT-006, 2026-12-13).
**Superseded in part:** reading or writing a class property or an accessor,
or using an enum, gives an edge, so the first known limit no longer holds;
setter-only accessors are searched, and a plain data property's search
finds its readers. See "Uses of properties, accessors and enums" (DT-015,
2026-12-15).
**Superseded in part:** the last known limit no longer holds: the search
of a constructor also proposes the classes that inherit it, which link to
it, so the `new Y()` sites of a subclass without a constructor are found
one hop further; see "Inherited constructors: the class links to the constructor it runs" (DT-016, 2026-12-20).
**Date:** 2026-12-11 (DT-004b).

### The first caller search freezes the event loop once per side

**Decision:** the language service's first `findReferences` on a side
builds its program and checker synchronously, which blocks the event loop
for a few seconds on a large program (2.8–4.9 s in the DT-002 spike). This
is accepted: it happens at most once per side (base only when a removed
symbol needs callers), Ctrl-C is honoured as soon as it ends, and the CLI's
existing "cleaning up" message appears then. A worker thread was
rejected.
**Why:** a worker would need the Projects rebuilt on its side of the
boundary, doubling memory and load time to save a few seconds of
unresponsiveness once per run.
**Date:** 2026-12-10 (DT-004b planning).

### Affected by a signature change

**Decision:** resolves ROADMAP open question 4. From each
`signature-changed` symbol S, computed on the final graph and separately
from the distances: its unchanged callers as S's incoming search shows them
(hop 1, any kind), and their unchanged callers as their own searches show
them (hop 2, only through hop-1 callers reached by `call` or `reference`).
Every unchanged symbol reached gets `affectedBySignatureChange: true`,
even one that is closer to another changed symbol. A path through a changed
symbol stops there, since that symbol was edited along with S. Out-chain
edges never count, and callers hidden by a cap are counted in
`hiddenCallers`, not flagged.
**Why:** the reviewer of a signature change needs to see which untouched
code calls it, directly or one call removed; a caller that only uses S's
type in an annotation is affected, but its own callers are not.
**Superseded in part:** readers and writers of a changed property, accessor
or enum are callers too, so they are flagged. A constructor that assigns a
changed property is its caller, so the `new` sites are two hops away and
are flagged as well; see "Uses of properties, accessors and enums"
(DT-015, 2026-12-15).
**Superseded in part:** from a changed constructor, a hop-1 caller that is
a class (a class declaration, or a variable holding a class expression,
`const Held = class extends X {}`) passes the flag on only through its
`call` edges: its `new` sites
and `super(...)` calls are flagged, and code that only names it in an
annotation, `instanceof` or another use is shown but not flagged (user
decision 1A, 2026-12-20); see "Inherited constructors: the class links to the constructor it runs" (DT-016, 2026-12-20).
**Date:** 2026-12-11 (DT-004b).

### Gaps in unchanged context are not reported

**Decision:** an explicit, scoped exception to "Honest about gaps":
unresolved edges that start in an unchanged context symbol are not
emitted, so `Walkthrough.unresolvedEdges` lists only gaps that start in
changed code, and `context.edges` holds only resolved edges.
**Why:** a gap in code the PR doesn't touch is not something the reviewer
can act on, and listing every gap found while walking up to three hops out
would bury the ones in the change. The context is bounded and marked by
its frontier, so nothing is presented as complete that isn't.
**Date:** 2026-12-10 (DT-004b planning, user decision 9B).

### Context caps: measured values

**Decision:** `CALLER_CAP` = 5 callers per searched symbol and
`TOTAL_CAP` = 200 context symbols, constants in
`context-expansion.ts`, not options.
**Why:** measured on 13 merged PRs from two of the DT-002 spike's repos
(an Angular app and a Node backend with a web front end; 1 to 67 changed
symbols each), running the stages up to `buildChangeGraph` with no caps.
Of 244 caller searches, half found no unchanged caller, the 95th
percentile was 2 and the largest 31; the caller cap is that 95th
percentile rounded up to a multiple of 5. With the caller cap at 5, the
context held 2 to 212 symbols per PR, 179 or fewer on 12 of the 13; the
total cap is the smallest multiple of 25 that leaves at least 90% of the
PRs uncut. The whole stage took at most 1.6 s per PR, the slowest single
search 0.47 s (the first on a side, which builds the language service),
so walking every candidate costs little.
**Superseded in part:** the values stay, but the total cap no longer rests
on leaving 90% of PRs uncut; see "Context caps: re-measured with property
and enum uses" (DT-015, 2026-12-15).
**Date:** 2026-12-11 (DT-004b).

### Bundled Angular compiler: 21.2.27, exact pin

**Decision:** component templates are parsed with `@angular/compiler`
21.2.27 (MIT), a dependency of `@diffthread/core` pinned exactly, imported
statically; never the reviewed repository's installed copy, which would
run package code from its `node_modules`. One fixed option set for every
template: the parser's defaults, with block (`@if`, `@for`) and `@let`
syntax on; no retry with other options. The exact pin makes the compiler
release part of DiffThread's own version, unlike ts-morph's range, since
a new parser release can read the same template differently. The
supported Node range follows the compiler's own, `^20.19.0 || ^22.12.0
|| >=24.0.0` (was `>=20`).
**Why:** 21.2.27 is the newest release that runs on the Node versions in
use (DiffThread's CI on Node 20, local Node 22.19, another project on
Node 22); 22.x needs Node 22.22 or later. Re-run of the
DT-002 template check with this release on an Angular 14.3 app: 125 of
125 component templates parse with no error, and the 12 whose text holds
`@`, `{` or `}` outside interpolations give no control-flow block or
`@let`, so the older syntax is not misread with blocks on; their member
reads (2,333) and template-local reads (509) are told apart by the
compiler's own binder. The compiler has no peer dependency, so it
installs without `@angular/core`.
**Date:** 2026-12-12 (DT-004c).

### Angular template edges

**Decision:** `buildChangeGraph` turns component template bindings into
edges. `angular-template-bindings` (Angular-specific) parses a template
into facts: a member of the component named through the implicit or
`this` receiver, and whether it is called, read or written. Template
locals (`let` variables, `#refs`, control-flow aliases, `@let`) are told
apart by the compiler's own binder; arrow-function parameters and
Angular's built-ins (`$any`, `$event`) are never members. Expressions are
read in interpolations, property, attribute and event bindings,
structural directives, `@if`, `@for`, `@switch` and `@defer` conditions,
`@let` values and ICU expressions. `template-edges` knows no framework:
it turns facts into edges with the existing kinds.

- **Kinds:** a call is `call`; a read, a write and a two-way binding
  (`[(x)]`, one fact) are `reference`. Unlike a TypeScript read of a
  property, which gives no edge, a template read does: reading members is
  most of what a template does.
- **Resolution:** each fact is looked up on the instance type of every
  class that uses the template, on the side the template is walked (head;
  base for a removed template, with base's classes under base paths; when
  the owner differs between sides, head's users). An inherited member
  resolves to the class that declares it. The rules of "Change graph
  edges" apply: a member in a package or lib gives no edge, a read or
  write of a parameter property gives none (it is not a symbol of its
  own), and a call to a parameter property, an abstract member, an
  interface member or a callback property is unresolved with the reason
  the same call in code gets. A member no using class has is unresolved,
  reason `template-member`, hint `Class: save(...)`, `Class: name` or
  `Class: name = ...`; a shared template's hint names the class with its
  file, `path#Class: save(...)`, so its gaps name each class even when
  two classes share a name.
- **Inline templates:** an inline `template:` string is parsed the same
  way, with the class as `from` (it has no template symbol); a value that
  is not a string literal is a warning. It is read on every walk of the
  class, so a class's walk and the search for its members' callers agree.
- **Resource-use links:** a class's walk gives a `reference` edge to each
  template and styles symbol it alone links (the class owns them); a
  shared template or styles symbol's walk gives one to each class using
  it (the file is used by each class). Both follow who owns the symbol,
  for DT-005's entry points.
- **Callers:** a template or styles symbol linked by one class is
  searched, and its caller is that class. A class member's callers also
  come from its own class's linked templates and inline template, parsed
  on the same side; no other template is read, so there is no scan of
  every template. A class's callers include the shared files that list
  it. As in "Caller search", a candidate is a caller only if its walk
  gives an edge to the searched symbol.
- **Location:** a template or styles symbol linked by one class is placed
  at its class's line in the class file; a shared one at line 1 of the
  shared file.
- **Warnings:** only for templates that changed, and inline templates of
  classes that changed: a template that could not be read or parsed (one
  warning naming the file; no facts from it), and one warning listing the
  pipes and custom elements (tags with a `-`, except `ng-container`) it
  uses, which M1 doesn't link (user decision 2A, 2026-12-10). Each is
  labelled with the side the template was walked on. An unchanged
  template in the context gives no warning and no unresolved edge (see
  "Gaps in unchanged context are not reported").

**Known limits:** a template of a subclass that uses an inherited member
is not found as that member's caller, since only the member's own
class's templates are read. Host bindings (`host:` and
`@HostListener`) are not read, so a member used only there has no
caller. An unchanged template that the bundled compiler cannot parse
yields no facts and no warning, so it is not found as a caller of a
changed member: the repo's own build rejects a template with a real
syntax error, which leaves only a template its older compiler reads
differently (0 of 125 in the DT-002 re-run). Several style files
linked by one class share its one `Class.<styles>` symbol; the first by
path stands for them. Pipes and child component tags are not linked:
that needs Angular module and import analysis. Line endings are
normalised to `\n` before parsing, so a CRLF checkout gives the same
facts.
**Why:** a changed `save()` with no caller, and a changed template with
no outgoing edges, hid what an Angular PR was about (DT-002). Reusing
`call` and `reference` (user decision 7A) keeps the edge contract small;
the template symbol as `from` already shows where an edge came from.
**Superseded in part:** a TypeScript read of a property gives an edge too,
so templates are no longer different in that; see "Uses of properties,
accessors and enums" (DT-015, 2026-12-15).
**Date:** 2026-12-12 (DT-004c).

### Story ordering: cycles

**Decision:** resolves ROADMAP open question 1. Entry points are computed
over the strongly connected components of the links between changed
symbols (see "Story ordering: entry points, steps and via"). A component
that no link from another component reaches gives exactly one entry point:
its first member in symbol order, the same order used for every other
entry point. A link from a symbol back to itself, directly or through
unchanged code, is ignored, so a self-recursive symbol is still an entry
point. Inside a story the walk never revisits a symbol already in that
story: the edge back to it gets no step, and that edge is where the cycle
is broken. So `renderNode` ↔ `renderChildren` (the `cycle` fixture) is one
story starting at `renderNode`, declared first, with `renderChildren` one
level below it.
**Why:** a cycle that nothing outside reaches still needs a story, and
only one, or its changes would be lost or shown twice. Choosing the member
by declaration order, not by which one a walk meets first, keeps the
choice independent of edge and traversal order, and puts the cycle's
start where a reviewer reading the file top-down meets it first.
**Date:** 2026-12-13 (DT-005).

### Story ordering: entry points, steps and via

**Decision:** resolves the ordering half of ROADMAP open question 2.

- **Links.** Every resolved edge links, whatever its kind (`call`,
  `reference`, `type-usage`; user decision 2B). A link from changed S to
  changed T is a resolved edge path from S to T whose inner symbols are
  all unchanged, found in `graph.edges` and `context.edges`; unresolved
  edges link nothing. One helper, `story-links`, computes the links in
  each stage that uses them, and both `findEntryPoints` and `orderStories` use it, so what
  reaches what can never differ between them. Of several paths, the one
  with the fewest unchanged symbols wins; then paths are compared hop by
  hop, each hop as (call position, target key), the result of a
  breadth-first search where the first arrival wins.
- **Entry points** are the changed symbols no other changed symbol links
  to, one per unreached cycle (see "Story ordering: cycles").
- **Positions.** `buildChangeGraph` returns, for the run only and never in
  the Walkthrough, each changed symbol's declaration position and each
  resolved `(from, to)` pair's earliest position in TypeScript code (user
  decision 1A). A position is the 1-based line counted as git counts lines
  (`\n` only) and the 0-based column in UTF-16 code units from that line's
  start, which are the same for an LF and a CRLF checkout; character
  offsets are not. A call, `new` or tagged template is positioned at its
  callee's name (the `.name` of a property access), so each call in a
  chain keeps its own place; types, heritage entries and identifiers at
  the node. The call position is looked up in the caller's head code,
  then its base code (a changed caller's call to a removed symbol exists
  only there).
- **Symbol order** (entry points, own-story symbols, children without a
  position): repo id, repo-relative path, declaration line, declaration
  column, qualified name, strings by code point. The declaration is on
  head, on base for a symbol only in base; a template or styles symbol
  linked by one class takes its class's position, a shared one, a
  `<module>` symbol and an unlocated change line 1, column 0.
- **Children order** (reading order): a step's links are compared by their
  hop positions, hop by hop: positions in head code first, then positions
  only in base code, then no position (template bindings and class ↔
  template links); a link whose hops are the start of another's comes
  first, so a direct link sorts before a via link through the same call;
  then the target in symbol order.
- **Steps.** A depth-first walk from each story's start, in children
  order. `depth` is 0 for the start and one more per level (user decision
  4A); the list order and the depths give the tree. `via` lists the
  unchanged symbols of the link's path, in order from the parent, and is
  absent on a direct link and at the start. A full step's `incoming` is
  every resolved edge of `graph.edges` into the symbol and its `outgoing`
  every edge from it, unresolved ones included, in `graph.edges` order. A
  symbol with two changes (a removed and an added change under one
  `SymbolId`) is two consecutive full steps, in `changes` order.

**Known limits:** template bindings and class ↔ template links have no
position, so they follow positioned children in declaration order, not
in template order.
**Why:** the reviewer reads a story the way the code runs: callees in the
order the caller calls them. Lines alone can't order two calls on one
line, and a chain such as `http.get(url).pipe(...)` would put every call
at the chain's start. Base positions sort after head ones because they
come from code the change removed.
**Superseded in part:** a member used by literal key is positioned at the
key; see "Uses of properties, accessors and enums" (DT-015, 2026-12-15).
**Superseded in part:** edge positions are no longer for the run only:
every use of each edge, not only the earliest, reaches the Walkthrough as
`edgeUses`, and story order still uses the earliest. Declaration positions
stay run-only. See "Uses: where each link and gap sits" (DT-021,
2026-12-20).
**Date:** 2026-12-13 (DT-005).

### Shared-symbol ownership

**Decision:** resolves the ownership half of ROADMAP open question 2. A
changed symbol reached by several stories is a full step in the first
story, in story order, that reaches it, and a `shared-ref` in every later
one, with `renderedInStoryIndex` pointing at that first story; the walk
does not continue past a `shared-ref`. A changed symbol that is not an
entry point and appears in three or more stories, in full or as a
`shared-ref`, under that plain rule gets a story of its own (user
decision 3A): these come first, in symbol order, then the entry-point
stories. Every other story then holds a `shared-ref` to it, even one that
comes earlier in the list, and the symbols it reaches are shown in full
in its story. In each story, a symbol reached again gets no step; an
own-story symbol of another story is a `shared-ref` to it; a symbol shown
in full earlier is a `shared-ref`; anything else is a full step.
**Why:** without it, a wrapper shared by many handlers is shown inside
whichever handler sorts first (DT-002 spike), and the rest of its
implementation with it. Counting stories, not callers, keeps a diamond
inside one story from counting and leaves a helper that only the shared
wrapper calls inside the wrapper's story.
**Date:** 2026-12-13 (DT-005).

### Mechanical and test buckets

**Decision:** `bucketMechanical` runs straight after `mapHunksToSymbols`,
before the graph (user decision 1A). It sorts every changed file and every
changed line into exactly one place: `storyChanges` (what the graph,
entry points and stories get), `mechanicalChanges` or `testChanges`.

- **Routing by owner.** A symbol's change (a story or formatting-only
  change) goes with its symbol's file; a line no symbol owns goes with its
  own file; a file with no hunks goes with its own path (head-side,
  base-side if deleted). So a linked template's lines go with the class
  that links it, as the mapper attributes them.
- **Whole-file rules, in precedence order** (user decision 4A), matched on
  the routing path with exact case, on the file name or on whole folder
  names, never across a `/`. Rule 1 comes from the diff; rules 2 to 5 are
  lists of names and patterns in `pipeline/file-rules.ts`:
  1. `rename-or-move`: a pure rename (renamed, not binary, no hunks)
     (user decision 5). A renamed binary whose content changed is not a
     pure rename. Every entry for a renamed file, whatever its reason,
     carries `oldFilePath`, so a move with only mechanical edits still
     shows where the file came from;
  2. `lockfile`: `package-lock.json`, `npm-shrinkwrap.json`,
     `pnpm-lock.yaml`, `yarn.lock`, `bun.lock`, `bun.lockb`, `deno.lock`;
  3. `generated`: `.generated.` or `.gen.` in the name, `.min.js`,
     `.min.css`, `.map`, `_pb.ts`, `_pb.js`, `.pb.ts`, anything under a
     `generated` or `__generated__` folder; and, as labels only (not C#
     support), `.g.cs`, `.g.i.cs`, `.Designer.cs`, a name ending
     `ModelSnapshot.cs`, and `Reference.cs` under `Service References` or
     `Connected Services`. Never read from `.gitattributes` or any other
     git-only marker (VCS boundary);
  4. `config`: `package.json`, `tsconfig*.json`, `jsconfig*.json`,
     `<tool>.config.{js,cjs,mjs,ts,cts,mts,json}` (also
     `<tool>.<variant>.config.*`) where `<tool>` is on an allow-list of
     build, lint, format and test tools in `file-rules.ts`, `.<name>rc`
     bare or with
     `.json`, `.js`, `.cjs`, `.mjs`, `.yaml` or `.yml`, `.editorconfig`,
     `angular.json`, `nx.json`, `pnpm-workspace.yaml`. Git-named files
     (`.gitignore`, `.gitattributes`) are not config: they fall through
     to `not-in-project`. Any `*.config.*` name was rejected: app code
     uses it too (Angular's `app.config.ts`, NestJS's `database.config.ts`),
     and hiding a real change is worse than showing a tool config as a
     story. A tool missing from the list is shown as code; supporting
     another ecosystem means adding its tool names to the list;
  5. test file: a script file named `*.test.*`, `*.spec.*`,
     `*.<name>-spec.*` (e.g. `.e2e-spec.ts`), `*_test.*` or `*.cy.*`,
     anything under a `__tests__`, `__snapshots__` or `__mocks__` folder,
     a `.snap` file. Plain `test/`, `tests/` or `e2e/` folders are not
     enough on their own, since they can hold shared helpers: such a file
     not named as a test is treated as code (a known limit).
- **Everything else.** A file a rule claims takes all of its changes.
  Otherwise a formatting-only symbol gives its file `formatting-only`, a
  line no symbol owns gives its file the mapper's reason (`not-in-project`
  or `outside-declarations`, the same names as `UnattributedReason`), and
  every other change stays in `storyChanges`, in the mapper's order.
- **Files with no hunks.** A binary is `not-in-project`; a program
  script file on the side it exists (an empty added file, a mode change)
  is `outside-declarations`; anything else is `not-in-project`.
- **Conservation.** The stage checks its own partition: each `+` and `-`
  line of every hunk, keyed by the hunk's own file, side and line, is
  placed exactly once, and each file with no hunks, keyed by its position
  in the diff, exactly once; a breach throws as a pipeline bug. With
  `orderStories` showing each story change exactly once, every hunk is in
  exactly one place, and `unclassifiedChanges` stays empty.
- **Test attachment** (user decision 3A). A changed test file is read on
  head (base when deleted), whether or not the tsconfig includes it:
  parsed on its own when outside the program, never added to it. Its
  `import` declarations and `import x = require()` are resolved with the
  loader's own module resolution, from the test's path, without recording
  gaps or changing `resolvedImport`; the checker then names each imported
  export's declaration, through re-exports. Type-only imports count; a
  namespace import counts every export; `import x = require()` counts
  `export =` or every export. A test is attached to each story change that
  is an imported symbol or nested under one (`Class.member`,
  `Class.<template>`, `Namespace.x`); with none, it is one
  `attached: false` entry. Formatting-only, mechanical and test-file
  symbols are never attached. `require()` calls, `import()`, mocks and
  test helpers are not followed. An import of a changed test that does
  not resolve (e.g. an alias only a test tsconfig defines) adds one line
  to `metadata.warnings`, so an `attached: false` that may be wrong is
  never silent.
- **Order.** `mechanicalChanges` by repo id, file path, reason and old
  path; `testChanges` by repo id, file path and exercised symbol key; both
  by code point, with duplicates removed.

**Known limits:** a generated or config file's symbols are seen by the
graph as unchanged code, so a changed generated type does not set
`hasChangedTypes`, and such a symbol can appear as context with changed
text. A file that an earlier rule claims (e.g. `__tests__/x.generated.ts`)
is not a test file for the graph either. Routing by owner means a
template or style file linked by a class in a test or generated file
appears only under its owner's
entry, and a linked file under `generated/` that belongs to a production
component is in its story; "every hunk in exactly one place" is read as
"every hunk is placed; a linked resource file is represented by its
owner's entry".
**Why:** bucketing before the graph keeps tests, config and generated
code out of the stories and out of the caller search, and hands the
graph, entry points and stories the one list they must agree on. Routing
by owner follows the mapper's attribution, so no line changes owner
between stages.
**Superseded in part:** formatting-only, not-in-project and
outside-declarations entries now list the lines they cover; see
"Partial-file mechanical entries carry their hunks" (DT-007a,
2026-12-14).
**Date:** 2026-12-13 (DT-006).

### Test files are outside the graph

**Decision:** a file the test rule matches (see "Mechanical and test
buckets") is external to the change graph, as package code is (user
decision 2A): no edge goes into it, no caller is found in it, and a
template's user class in it gives no edge, whether the test changed or
not. The rule is checked on the head-side path, the one symbols are named
by and the bucket routes by, so a file renamed into a test name is a test
on both sides and one renamed out of it is code on both. One check, in
`TargetSide`'s external test, serves the walk and the caller search.
`buildChangeGraph` throws, as a pipeline bug, when a change it is given
is in a test file.
**Known limits:** production code calling into a test file gets no edge;
an `any`-typed call chain rooted in a test-file declaration gives no edge,
as one rooted in a package does; an untyped re-export hop through a test
file reads as `dependency-import-unresolved`, not `unresolved-import`.
**Why:** tests calling changed code are not part of the change a reviewer
reads, and as callers they used up the per-symbol caller cap of 5 that
production callers need.
**Date:** 2026-12-13 (DT-006).

### Partial-file mechanical entries carry their hunks

**Decision:** a `MechanicalChange` whose reason is `formatting-only`,
`not-in-project` or `outside-declarations` carries `hunks`: the hunks, or
slices of hunks, of the file it covers (user decisions 1B and 2A, the
same `DiffHunk` slices a story step carries). These are the reasons the
mapper gives line by line, so they can cover part of a file.
`not-in-project` is one of them because "in the program" is decided per
side: a file moved into the tsconfig's `include` with edits, or a linked
template's slices no class claims, puts some lines in a story and the
rest in `not-in-project`. An entry that stands for a file diff with no
hunks (an empty added file, a mode change, a binary) has `hunks: []`;
when git gives one path two diffs (a type change), that holds per diff. The whole-file
reasons (`lockfile`, `generated`, `rename-or-move`, `config`) never carry
`hunks`: the whole file is the answer, and a lockfile's hunks would bloat
the JSON. `hunks` is sorted by `newStart`, then `oldStart`, `newLines` and
`oldLines`; the slices of one entry never share all four. Text files
outside the program (README, JSON, HTML) carry their hunks too.
`SCHEMA_VERSION` goes to 0.11.0.
**Rejected:** line ranges instead of hunks (a second line-numbering rule
next to the one the stages share); folding import edits into the story
step of the file (an import is not a symbol's change, and the step would
claim lines it does not own).
**Why:** a file that is both a story step and a mechanical entry must say
which lines are which, or the reader sees the same file twice with
nothing to tell the parts apart; with every changed line in exactly one
step or entry, the output alone can be checked line by line.
**Date:** 2026-12-14 (DT-007a).

### Text output

**Decision:** `diffthread analyze` prints readable text by default and the
Walkthrough JSON with `--json` (layout agreed in DT-007 planning, user
decision 3). A header names the repos, both refs with their commits and
the tsconfig. Then come Stories, Mechanical changes, Test changes,
Unresolved references and Warnings, separated by blank lines, with
Unclassified changes last and only when there are any (a pipeline bug).
A non-empty section is `<Heading> (<count>)` and its lines. An empty one
is the single line `<Heading>: none`, so a reader can tell "nothing" from
"not shown".

- **Steps** are indented two spaces per depth level, starting at two
  spaces for depth 0:
  `<name> (<kind>, <change>) <file>:<line>`. The location is the step's
  first hunk: its first changed head line, or its first base line followed
  by ` in the old code` for removed code or a hunk that only removes lines.
  Lines are numbered with core's `changedLineNumbers`, the rule the
  pipeline uses. A step reached through unchanged code adds
  `, via <name> (<file>:<line>)`. A shared ref is
  `<name>: shown in story <n>`.
- **Mechanical entries** with `hunks` show their changed lines as ranges
  (`line 2`, `lines 1-3, 7`, `old line 4`), and name every story with a
  full step in the same file ("the rest of this file is in story 1").
  The singular `line` for a single line was a readability tweak made
  while reviewing the snapshots.
- **Test entries** are grouped by repo and file, in first-appearance
  order, one line each.
- **Unresolved edges** read `<from> (<file>) calls <hint>: <reason>`,
  with `uses` for a reference and `uses type` for a type usage.
- The formatter sorts nothing but line numbers inside a range list and
  story numbers: the Walkthrough's own order is the reading order.
- ASCII decoration only, `\n` line ends and no escape codes, so the text
  is the same on every OS and terminal, safe to redirect to a file, and
  can be compared byte for byte in snapshots. Control characters that
  come from the reviewed code (a name, a path, an unresolved hint) are
  written as `\n`, `\r`, `\t` or `\xHH`, so a crafted file name cannot
  move the cursor or recolour the terminal. A backslash is not escaped:
  the text is for reading, not for parsing back; `--json` is exact.
- **Known limit:** a linked `.html` template that was renamed and whose
  first hunk only removes lines shows its new path with the old line
  number (`new.html:4 in the old code`). A `DiffHunk` carries only its
  head path, so the old path of a linked file is not in the Walkthrough.

**Why:** the text is what a reviewer reads first, so it follows the
reading order the stories already have and says where each change is in
one glance, while the JSON stays the full contract.
**Superseded in part:** a step's location is its first changed line with
code, searched hunk by hunk, not the first changed line of its first hunk,
see "Blank lines go with the code they touch" (2026-12-17).
**Superseded in part:** a step with no hunks shows the line its symbol is
declared at, then `no changed line of its own`, and "the rest of
this file is in story" finds such a step by its symbol's file, see
"Symbols with no changed line of their own" (DT-013,
2026-12-19).
**Date:** 2026-12-14 (DT-007b).

### Stage timings: core reports, the CLI times

**Decision:** `analyze()` takes an optional `onStage(stage)` callback,
called as each `AnalysisStage` starts (`cleanup` included, also after a
failure); the CLI's `--timings` flag records the clock at each call
(`CliDeps.now`, `performance.now()` in production) and prints one
`diffthread: timing <stage> <ms> ms` line per stage on stderr after a
successful run. A callback that throws on `cleanup` cannot stop the
checkouts being removed or replace the run's outcome: its error goes to
`onDiagnostic`.
**Rejected:** `analyze()` timing itself: core must not read a clock at
all. The core lint now bans `performance` and `process.hrtime` next to
`Date`, and the CLI formatter files get the same determinism rules as
core, since their output is snapshot-tested byte for byte.
**Why:** timings are run-dependent and must never reach the Walkthrough
(see "No run-dependent data in the Walkthrough"); keeping the clock in the
CLI keeps core deterministic by construction.
**Date:** 2026-12-14 (DT-007b).

### Fixture commits have fixed hashes

**Decision:** `buildFixtureRepo` sets `GIT_AUTHOR_DATE` and
`GIT_COMMITTER_DATE` to one fixed value (git's raw `<epoch> +0000` form,
no date parsing) beside the fixed identity, so a fixture's commits, and
the refs and commits the Walkthrough records in `metadata`, are the same
on every run and OS. Fixture files are all mode `100644` with no symlinks
and `.gitattributes` keeps them LF, so the trees match across OSes too. A
test pins the `simple-call-chain` hashes, so a cross-OS difference fails
there with a clear message rather than in every snapshot.
**Why:** the end-to-end snapshots compare the whole Walkthrough with
nothing stripped (EP-001), which needs the hashes in it to be stable.
**Date:** 2026-12-14 (DT-007b).

### Story ordering: confirmed on real changes

**Decision:** the story order stays as DT-005 built it (user decisions,
2026-12-15). Six real changes, four PRs and two commits from an Angular
repo, a Node repo and DiffThread itself, all read naturally to the user.

- **Cycle rule: confirmed.** A cycle that nothing outside reaches starts at
  its first member in symbol order. It was judged on a real cycle of six
  symbols. That case is a commit: no merged PR scanned had a cycle the
  rule decides.
- **Two paths that share a first call site: kept.** The tie is still
  broken by the next hop's position. No tie between positioned calls
  appeared in 130 runs over merged PRs; only template links, which have no
  position, tie.
- **Removed symbols: kept.** They still sort by their line in the old code.
- **Own-story threshold: kept at 3,** with type use and references
  counting as well as calls.
- **Near-identical stories are not grouped.** A third of the merged PRs
  have three or more, but they read well, because each follows its own use
  case.
- **Locale strings stay unlinked for now.** This settles the follow-up
  deferred in "Angular templates and styles: linked resources". A third of
  the merged PRs change a locale file and 64% of the changed keys appear
  literally in story code, so linking them is possible later.
- **The `templateUrl`-in-a-constant warning keeps its scope:** it never
  appeared.

**Why:** the alternatives to these rules would change some stories, but the
user found no story that read wrongly under the current ones. The problems
found were missing links and display, not order; they are in the findings
of DT-008 (#65).
**Date:** 2026-12-15 (DT-008).

### Uses of properties, accessors and enums

**Decision:** code that reads or writes a class property, an accessor or an
enum gets a `reference` edge to it. The caller search finds the same uses
from the other end, since the walk still decides.

- **Kind:** `reference`, as for module-level variables and template reads.
  A new `read` kind was rejected: it breaks the JSON contract and splits
  property reads from variable reads.
- **Writes:** a write links exactly as a read does, and the output does not
  tell them apart. Writing to a setter runs its code (user decision 2A,
  2026-12-15).
- **Targets:** a property or accessor only when it is a symbol of its own
  (in its file's symbol index), so members of class expressions and local
  classes are not targets. An enum is a target, its members are not:
  `Color.Red`, `Color['Red']`, `Color[name]` and `Object.values(Color)` all
  name `Color`.
- **Forms:** property access, optional chaining, `#private` names, literal
  keys (`service['limit']`), and object patterns in variables, parameters
  and `for…of`, nested and renamed ones included. A shorthand binding
  (`const { limit } = service`) is looked up on the pattern's type.
- **Unions:** each class member of a union receiver gets an edge, also
  through a type parameter bounded by a union; interface fields among them
  are dropped. When a symbol's own value declaration is not a target (a
  class merged with an interface that declares the field first), its first
  repo declaration that is one is used.
- **Gaps:** a run-time key is an unresolved `reference`, reason
  `dynamic-property-access`, when the receiver, or a part of its union or
  intersection, is an instance of a class declared in repo code, `this`,
  generic instances and type parameters bounded by one included. The hint
  is the access (`service[key]`); a computed key in a pattern uses the
  value the pattern takes apart, or only `[key]` when that is not written
  beside it (a parameter, a nested pattern, a `for…of`); a default value is
  not named.
- **Positions:** a use is positioned at the member's name, its key
  (`'limit'` in `service['limit']`), or its name in a pattern.
- **Not listed, a scoped exception to "Honest about gaps"** (user decision
  1A, 2026-12-15): uses of interface and type-literal fields, array, map and
  record lookups (a class with an index signature, own or inherited, is
  one), run-time keys on mapped types, and `any` values.
- **No call-only reasons:** an abstract property, or one of a
  token-injected class, resolves to its declaration.
- **A callee counts once:** a member that is called, also through
  parentheses or `!`, gives only its `call` edge. Behind an `as` cast it is
  still a value use.

**Known limits:** no edge for a constructor parameter property,
destructuring into existing variables (`({ limit } = service)`; only a
run-time key directly in such a pattern is listed, not one in a nested
pattern or a `for…of`), a constant key (`service[KEY]`, listed as a
run-time key), rest and spread, or a property named only in a type
(`Service['limit']`). A use through a base class links to the base member,
so it is not found for an override, and a use through an interface is not
linked. On an intersection of classes that declare the same member
(`Service & Inner`), only the first declaration, by path and position, is
linked. A call through an unset function property stays unresolved and is
not also a read. Two forms link when the code that uses them is walked, but
the reference search does not propose them, so a changed `limit` does not
find that reader: a literal key behind `?.` on a receiver that may be
undefined (`service?.['limit']`), and a quoted key in a pattern
(`{ 'limit': max }`, `{ ['limit']: max }`).
**Why:** a changed property or enum that is only read had no readers, the
signature-change flag could not reach them, and nothing said so: in DT-008,
82 stories in 27 of 130 runs were a single enum with no links. Listing
plain-field reads as gaps would add about 180 to 250 entries to the 2 to 9
listed today on three of this repo's PRs, burying the real ones.
**Date:** 2026-12-15 (DT-015).

### Context caps: re-measured with property and enum uses

**Decision:** `CALLER_CAP` stays 5 and `TOTAL_CAP` stays 200 (user decision,
2026-12-15). A symbol that three or more stories use still gets its own
story, placed first, properties and enums included (user decision,
2026-12-15).
**Why:** the stages up to `orderStories` ran without and with the links of
"Uses of properties, accessors and enums" on 116 merged PRs from an Angular
app, a Node backend with a web front end, and DiffThread's core.

- **Caller cap:** the 95th percentile of unchanged callers per search is 2
  both without and with the links (10,905 and 11,811 searches), which rounds
  up to 5.
- **Total cap:** the old rule, the smallest multiple of 25 that leaves 90%
  of PRs uncut, gives 875 with the links. The sample causes most of that: it
  gives 800 without them, because this sample has far larger PRs than the
  first. On the 83 PRs of at most 67 changed symbols, the first sample's
  range, it gives 325 without and 375 with the links. The same number of PRs
  hit the cap of 200 either way (42), and a context several times larger is
  more than a reviewer reads, so the cap stays.
- **Stories:** 2,979 became 2,337, and single-step stories fell from 1,481 to
  841 (property 610 to 132, enum 82 to 53, other 789 to 656). Own stories
  for properties went from 0 to 44 and for enums from 5 to 50, all but 2 of
  the new ones in PRs of more than 67 changed symbols.
- **Affected and gaps:** symbols flagged as affected by a signature change
  rose from 1,441 to 2,263. Unresolved references stayed at 657.
- **Time:** the stage's median was 0.9 s both ways and its largest 9.3 s
  without and 8.7 s with the links. Four PRs, of 388 to 1,402 changed
  symbols, took over 5 s with the links, three of them also without. The
  slowest single search took 0.9 s.

**Date:** 2026-12-15 (DT-015).

### Blank lines go with the code they touch

**Decision:** when a hunk is sliced by owner, a changed blank line (nothing
but whitespace after its marker, `\r` included, so CRLF slices as LF does)
is not shown in a piece of its own. `hunk-slices` applies three rules, so
the script mapper and the template and style mapper both get them:

1. **Join.** Within a run of lines changed the same way (all added or all
   removed; an unchanged line ends the run), a group of blank lines with
   one owner takes the owner of the group directly above it if that group
   has code, else of the one directly below on the same terms. Only the
   group directly beside counts and "has code" is read from the text, so
   joins never chain and the order of processing does not matter. A group
   holding any code never moves, so a blank line beside an import, a
   comment, a class header or a closing brace of its own owner stays.
2. **Nearest code.** A piece that still holds no line of code, unchanged
   lines it was given included, also shows the unchanged lines directly
   above it, up to and including the first with code; if a changed line or
   the start of the hunk comes first, the lines below in the same way. The
   neighbouring piece keeps that line: an unchanged line can appear in two
   pieces, a changed line never does (`DiffHunk`'s doc comment says so).
   The search never crosses a changed line, so a piece stays one run of
   lines and its numbering stays right.
3. **Changed code beside it.** When neither search reaches unchanged code,
   the blank group takes the owner of the changed group directly above it,
   of either kind, else directly below (user decision B, 2026-12-17), if
   that group will be shown with code: it has code, or it is a blank group
   that rule 2 shows with unchanged code. Rule 3 runs after rule 1 is done,
   on the groups as rule 1 left them, so a blank neighbour that joined code
   counts as that code. A group rule 3 moves is never one it moves another
   to, so its joins never chain either.

Rules 1 and 3 run before the hunk is checked for a single owner, so a hunk
left with one owner is kept exactly as the diff gave it, context included.

- **Edge of added or removed code:** a blank line there goes with that
  code, even with unchanged code on its other side (user decision A,
  2026-12-16). A class whose own changed lines were only such blank lines
  is no longer a changed symbol, and a file's `outside-declarations` entry
  made only of them disappears.
- **Tie-break:** above before below, in all three rules. A piece then
  usually starts with code, and git's indent heuristic usually leaves the
  blank line at the end of an added block.
- **Step location** in the text output: searching the step's hunks in
  order, the first added line with code (never for a `removed` change),
  else the first removed line with code, followed by ` in the old code`;
  the file is that hunk's. With no changed line of code at all, the first
  changed line of the first hunk, as before. Lines are still numbered with
  `changedLineNumbers`.
- `isFormattingOnly` is unchanged: spans start and end on code or
  comments, so a symbol whose span holds a moved blank line also touches
  the changed line it joined.
- **Walkthrough JSON:** `SCHEMA_VERSION` stays, as no type changes and a
  piece is still a correctly numbered `DiffHunk`. What a consumer can newly
  see: an unchanged line in two pieces of one diff hunk (rule 2), and a
  piece holding a blank line changed the other way from its symbol's change
  (rule 3).

**Known limits:** a hunk with no line of code at all, changed or
unchanged, is sliced as before. So is a blank group whose neighbours are
only other blank groups that rule 3 moves (added and removed blank lines
alternating, with three or more owners and no unchanged code in reach).
Through rule 3 a `removed` symbol's hunks
can hold an added blank line, and an `added` symbol's a removed one; which
it is comes from the symbol's presence on each side, never from its lines.
A symbol whose signature or own code changed but whose only changed lines
were blank is no longer named: its change shows under the symbol its blank
lines joined (DT-013 reports symbols with no changed line of their own).
So is the old component's `template` or `styles` symbol when a linked file
moves to another component and every line it removes is blank: rule 3 can
give those lines to the new component's added code.
**Rejected:** copying nearby changed lines into the blank line's piece,
which shows a changed line twice; taking the shared unchanged line away
from its neighbour, which needs an order between pieces so that they don't
take each other's lines.
**Why:** in DT-008's runs over merged PRs, 1287 of 11360 pieces of diff
(about 1 in 9), in 39 of 130 runs, were blank lines with nothing around
them, and a reviewer can't tell where they are. Most were
`outside-declarations` entries (210 of 240 on three of this repo's PRs).
On 23 of this repo's merged PRs the rules leave no such piece, in steps or
entries, and remove one step, a class whose own changes were only blank
lines; no other step is added, removed or moved.
**Superseded in part:** the known limit on a symbol whose only changed lines
were blank: it is named, with no hunks, when its signature or own code
changed, see "Symbols with no changed line of their own" (DT-013,
2026-12-19).
**Date:** 2026-12-17 (DT-022).

### Symbols with no changed line of their own

**Decision:** a symbol that differs between base and head but owns no changed
line is named too. Line ownership and slicing stay as they are, so every
changed line is still in exactly one place; after a file's hunks are sliced,
`lineless-symbols` compares the file's symbols on both sides and
`mapHunksToSymbols` adds each one that differs and got no slice, with
`hunks: []` and the new `SymbolChange.line`.

- **Which symbols.** In base or head only: `removed` or `added`. On both
  sides: `signature-changed` when the printed signature differs, else
  `modified` when its own code differs. Own code is the tokens inside the
  declaration itself: no comments, no nested symbols, and not a declarator's
  shared keyword, comma or semicolon. A new sibling beside a declarator, or
  a file header that attaches to the first function once the import between
  them goes, therefore changes nothing.
- **What this finds.** Code commented out or back in with `/*` and `*/` on
  lines of their own; code that parses differently after an unbalanced
  backtick or brace; a later declarator whose shared keyword or modifier
  changed; one overload or accessor of several commented out; a method that
  changes class because only the lines between the classes moved.
- **Shared lines** (user decision, 2026-12-19). A symbol on a line that
  `<module>` or a one-line class owns is named when it changed. The line
  stays under its owner. A call on a line that `<module>` owns then has two
  edges, one from `<module>` and one from the declaration.
- **`<module>`** counts here only for its loose statements. When it exists
  through shared lines alone, commenting one out lists the declarations on
  it and not `<module>`.
- **Renamed containers** (user decision, 2026-12-19). The untouched members
  of a renamed class or namespace are left out, and so are functions wrapped
  in a new namespace: the container is listed, and repeating every member as
  `removed` and `added` would bury it. A removed and an added symbol are the
  same untouched member when both hold:
  - they sit in the same place: neither owns a changed line, each span starts
    and ends on the same unchanged lines, counted among the file's unchanged
    lines, at the same columns, and the kind and signature are equal. A
    changed line inside a nested symbol doesn't count, so editing one method
    of a class in a renamed namespace lists the method and not the class;
  - the container was renamed: the removed one's class or namespace is not
    in head, and the added one's is not in base. A class and a namespace of
    the same name are two containers. The file's top level counts as meeting
    this.

  The count of unchanged lines is the same on both sides for the same line,
  so nothing is matched by likeness. Members that move between two
  containers that both still exist, or when two merge or one splits, are
  listed.

- **Location.** `line` is the 1-based line of the first declaration, counted
  as git counts lines, on head, or on base for `removed`, as on
  `ContextSymbol`. It is present exactly when `hunks` is empty. `<module>`
  has no declaration, so it is its first loose statement on that side, not
  the statement that was commented out, or its first shared line when it has
  none. The graph still places `<module>` at line 1.
- **Text output.** Such a step reads
  `<name> (<kind>, <change>) <file>:<line>, no changed line of its own`, with
  ` in the old code` after the line, and the old path, for `removed`. The
  note does not say that no line changed: on a shared line one did, but
  another symbol owns it.
- **Formatting-only** (user decisions, 2026-12-19). A symbol whose signature
  changed is never `formatting-only`: `b = 2;` re-indented while
  `let a = 1,` above it becomes `var a = 1,` is `signature-changed`. Nor is
  a class or `<module>` that owns a changed line and gained or lost a symbol
  inside it: when the lines between two classes move and a method changes
  class, both classes are `modified` and show those lines. Only the owner of
  the line is checked, so a method that is only re-indented stays
  `formatting-only` when its class gains another. A class whose own lines are
  only re-indented while it gains a method is `modified`.
- **Skipped files.** A file that is in the program on one side only gets no
  such changes, since every symbol in it would be listed; its symbols with
  changed lines are reported as before. A pure rename is not compared.
- **Cost.** Signatures are compared for every symbol without a slice. Own
  code is compared only when the declaration's text differs, because
  collecting it for every symbol is quadratic in a file's symbols.
- `SCHEMA_VERSION` goes to 0.12.0: `hunks` may be empty.

**Known limits:** a symbol whose text and signature are equal counts as
unchanged even when the code around it makes it parse differently (a file
that becomes a module, where `await` at the top level changes meaning). A
keyword change above a later destructured declarator (`let a = 1,` then
`{ b } = source;` becoming `const`) is listed under `a` only: `{ b }` belongs
to `<module>`, which has no signature. A step does not say which edit caused
it. A renamed class is still `removed`
and `added`, and so is a member of it whose own line changed.
**Rejected:** a step that shows the symbol's unchanged code as a hunk (a
larger output, and nothing to show for declarations that share a line); a
separate list outside the stories (it loses the links to callers); pointing
at the edit that caused it (the cause can't always be known, so it would be
a guess); a reason field (empty `hunks` has one cause).
**Why:** a function commented out was shown only as an unnamed
`outside-declarations` line, its callers had no link to it, and a method
that changed class could show as `formatting-only`. On 120 merged PRs from
three repositories the rules add 7 changes in 2 PRs: 6 declarations on
shared lines, and a method of a renamed class whose body merged two old
methods. Without the renamed-container rule they add 59.
**Date:** 2026-12-19 (DT-013).

### Local server for `diffthread view`

**Decision:** `diffthread view` serves the page from `127.0.0.1`, on a port
the system picks, at `http://127.0.0.1:{port}/{key}/`, where the key is 32
random bytes made on each start. The address and the expected `Host` are
built from the address and port the running server reports. Every request
is checked before its path or method is read, and a wrong or missing
`Host`, an `Origin` other than the page's own (`null` included), or a
wrong or missing key gets a 403 with no detail. `Host` must be exactly
`127.0.0.1:{port}`, so `localhost` is refused too; the key is compared in
constant time. Only GET and HEAD are answered (else 405), and only for a
name in the list of files read at start (else 404), so no path can reach
another file.

- **Headers on every answer:** a content security policy that starts from
  `default-src 'none'` and allows only `'self'` for scripts, styles,
  fonts, images and connections, and nothing for `base-uri`,
  `form-action` and `frame-ancestors`; `Cache-Control: no-store`;
  `X-Content-Type-Options: nosniff`; `Referrer-Policy: same-origin`. No
  `Access-Control-*` header. Not `no-referrer`: it can turn the `Origin`
  of a later same-page POST into `null`, which the server refuses.
- **The key is the first part of the address** (user decision,
  2026-12-20). The page links relatively, so every script, style and
  later data request carries it.
- **Stopping closes open connections itself.** Closing only the server
  waits for the browser's idle connections, and Ctrl-C appeared to hang.
  A second stop does nothing more.
- **Text only.** Reviewed code is never rendered as HTML. Lint bans, in
  `packages/web/src`, every name that renders raw HTML wherever it
  appears (as a JSX attribute, an object key, a quoted key or a member):
  `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`,
  `insertAdjacentHTML`, `insertHTML`, `setHTMLUnsafe`, `parseHTMLUnsafe`,
  `createContextualFragment`, `srcdoc`, `srcDoc` and `DOMParser`; and
  `document.write` and `writeln`. It is a `no-restricted-syntax` rule,
  like the determinism rules, so no plugin is needed.

**Known limits:** the address, key included, stays in the browser's
history and shows in the process list while the browser opener runs; the
key is useless once the run ends. Over SSH the same port number must be
forwarded, since `Host` is checked; for the same reason the port
forwarding of VS Code Remote, Dev Containers and Codespaces, which opens
`localhost` or another address, is refused. Lint can't see a raw-HTML
name reached through a computed name (`el[name]`) or another name for
`document` (`const d = document`); the content security policy still
blocks inline scripts. Node answers an HTTP/1.1 request without `Host`
with its own 400 before the check runs; an HTTP/1.0 one reaches the check.
**Rejected:** a cookie, because browsers send a `127.0.0.1` cookie to every
local port; the key after `#`, because the page itself would load without
it; relying on the browser's own protections, since past leaks from local
development servers came from missing Host and Origin checks
([GHSA-vg6x-rcgg-rjx6](https://osv.dev/vulnerability/GHSA-vg6x-rcgg-rjx6)).
**Why:** the page will hold private code under review, and any website the
reviewer has open can send requests to a local port.
**Date:** 2026-12-20 (DT-024).

### The page ships inside the CLI package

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

**Why:** one install, nothing to download at run time, and the licenses of
what the page bundles travel with it.
**Date:** 2026-12-20 (DT-024).

### Page tools on Node 20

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

**Why:** dropping Node 20 for test tools alone would drop it for users too,
since the CLI ships the page.
**Date:** 2026-12-20 (DT-024).

### Opening the browser

**Decision:** `diffthread view` prints the address on stdout first, then
opens it with the `open` package (MIT) rather than code of our own per
system; `--no-open` only prints it. On macOS and Linux `open` returns once
the opener has started, so the command also watches the opener until it
ends and counts a non-zero exit or a kill as a failure; on Windows the opener
has already ended by then, so its exit code is read at once. The command
never waits on the opener, and a running opener never delays the exit.

- **When the browser can't be opened, the command keeps running** (user
  decision, 2026-12-20), and one line on stderr says so.
- **A late result is ignored** (user decision, 2026-12-20): once stopping
  has begun, and after the first 10 seconds. On Linux the opener can live
  as long as the browser it started. The time comes from `CliDeps.now`.
- **Exit code.** Ctrl-C (or SIGTERM) ends `view` with exit code 0, since
  that is how it is closed. `analyze` keeps 130 and 143.

**Why:** over SSH, or on a machine with no browser, the printed address is
still usable; a note about an opener that ended long after the page opened
would only confuse.
**Date:** 2026-12-20 (DT-024).

### Inherited constructors: the class links to the constructor it runs

**Decision:** a class that declares no constructor runs the one it
inherits, so the class itself gets a `call` edge to it, positioned at its
`extends` entry, with the hint `extends <base>` (`extends mixin(...)`).
`new Y()` keeps its edge to `Y`, so a trace runs `new Y()` → `Y` → the
constructor (user decision, 2026-12-19).

- **Nearest declared constructor.** Each class without one links straight
  to the nearest constructor declared up its chain, not to the class above
  it, so `new Z()` two levels down stays within the two incoming hops. The
  `type-usage` edge `Z` → `Y` still shows the chain. With no constructor
  anywhere above it, a class gets no such edge.
- **Following the base by its type.** Each `extends` expression is
  followed by its type, which covers names, aliases, namespaces, variables,
  parentheses, generics and mixins with one rule. When the type names a
  class, that class's own constructor is taken, else its base is followed
  the same way; when it names none, the declarations of the type's
  construct signatures are taken, without repeats, in signature order. A
  union base is followed member by member, so it links to every class in
  it. A class already visited ends the climb, so a cycle, a class that
  extends itself and `extends null` end with no edge.
- **Gaps,** with existing reasons, decided in this order: the type gives a
  constructor declaration → linked (also for a mixin parameter typed
  `typeof X`); the base is a function's parameter (a class inside a mixin)
  → `callback-parameter`, wherever the parameter's constraint is declared;
  a construct signature or constructor type in repo code →
  `interface-member`; `any` → nothing when the expression starts with a
  name from a package (`extends wrap(Local)`), else the broken-import gap
  inside it when there is one, else `any-typed` (a package name elsewhere
  in it, as in `extends makeBase(helper)`, does not hide the gap). A
  constructor in a package or the standard library gives no edge and no
  gap (`extends Error`). The class's own `extends` expression gets no
  second gap when an import inside it is broken, whatever its shape
  (`extends Missing`, `extends mixin(Missing)`), or when its first name is
  not declared at all (`extends Undeclared`), since the walk already lists
  that import or name. A gap belongs to the class, so it is listed only
  when that class changed ("Gaps in unchanged context are not reported").
- **`super(...)`** applies the same rule one level up: into a class it
  links to that class's constructor, else to the class, abstract or not,
  with no `abstract-member` gap; through a mixin to the constructor the
  type gives; through a parameter it is `callback-parameter`, where it gave
  no edge before.
- **Finding the subclasses.** The caller search of a constructor (from its
  class), of a class without one, and of a variable whose type can be
  constructed also follows every use of the class's name inside an
  `extends` clause, anywhere in the expression (`extends (X)`,
  `extends mixin(X)`), and inside the initialiser of a variable or a
  default export whose type can be constructed (`const Mixed = mixin(X)`,
  `const Held = X`), and inside the type of a parameter or variable written
  `typeof X` (`function mixin(Base: typeof X)`, `const B: typeof X = pick()`),
  then searches that class's or name's own uses the same way. A function
  found through its parameter is proposed and not followed further. Only
  a search from a constructor follows classes more than one level down:
  from a class without one, or a variable, a class further down links to
  the nearest constructor, never to the class searched. A type argument
  (`extends Repo<User>`) is not a use of the class. A
  class without a constructor is proposed as a candidate; a
  class with one has that constructor proposed, and the path stops. A
  class expression held in a variable, named or not and directly or inside
  a call (`const E = wrap(class extends X {})`), is searched by the
  variable's name, an unnamed default export by its `default` keyword. The walk still decides who is a caller, so
  proposing too many is safe and there is no second linking rule.
  Candidates keep their `symbolIdToKey` order, each reference search runs
  once per side, and the expansion yields between searches, so an abort
  stays prompt with many subclasses.
- **Affected flag and frontier:** two rules change, recorded on "Affected
  by a signature change" (user decision 1A) and "Context expansion"
  (user decision 2A).
- **Caps** are not re-measured: only constructor searches gain callers.
  Subclasses compete with direct `new X()` sites for the `CALLER_CAP`
  slots, in key order, and the rest are counted in `hiddenCallers`, as
  before.

**Known limits:** from the constructor's side, a base reached only through
other code (an object's property, destructuring, a function that returns
the class without taking it, a parameter's default value as in
`(B = X) => class extends B {}`) is not found, though the class links to
the constructor. A mixin's own constructor is not linked, only the one its
type gives. `new (One)(1)` is linked but not found from the constructor,
as before. The subclass takes one of the two incoming hops, so code that
calls the `new Y()` sites is past the limit; the frontier says so
(`depth-limit`). When a class without a constructor switches parent, its
own subclasses (`Z extends Y`) reach it only through `type-usage`, so
they are shown but not searched, and their `new Z()` sites are neither
found nor marked on the frontier.
**Rejected:** linking `new Y()` straight to the inherited constructor. A
new subclass thrown in a changed function then splits into a story of its
own, and a subclass that switches parent loses its `new` sites.
**Why:** when a base constructor changed, the `new` sites of its
subclasses were neither found nor flagged, and nothing in the output said
so. TypeScript's reference search from a constructor returns `new` sites
but not `extends` clauses, and `super(...)` only when the class name is
the direct `extends` expression, so the subclasses are searched for
separately. On a prototype, with 400 subclasses in 800 files, a changed
base constructor took 0.71 s (0.34 s without the subclass search).
**Date:** 2026-12-20 (DT-016).

### Uses: where each link and gap sits

**Decision:** the Walkthrough lists, in `edgeUses`, every place in
TypeScript code where each of its edges is made, links and gaps alike
(TD3 of the DS-001 technical design). Schema 0.13.0.

- **A use** is each place the walk of the edge's `from` symbol makes the
  edge, from the start of that node to just past its end: a callee's name
  (the `.name` of a property access, otherwise the whole callee, so
  `(b)()` spans its parentheses and `handlers[name]()` the access; a
  property access with no name, `foo.()` in code that doesn't parse, is a
  whole callee too, so its use is not empty, and never its arguments), a
  type's name (`Repo` in `Repo<Box>`, `ns.Base` in `extends ns.Base<T>`,
  never its type arguments), for a class's link to the constructor it
  inherits its `extends` entry (which names the base it extends, not
  always the class whose constructor it runs), a name used as a value, a
  literal or run-time key, or a name in a pattern. A type with no name, in
  code that doesn't
  parse (`<>`, `x: = 1`), has an empty use, its start equal to its end: it
  marks where the name is missing, and a consumer shows it as a mark on its
  line, since there is nothing to highlight. Widening it to the code around
  it was not taken: `type K = ;` would cover the whole declaration, and
  `<>foo` the use of `foo`. A JSX tag name is a name like any other, so
  `<Card>…</Card>` has two uses, the opening and the closing tag. A use on
  an unchanged line is listed too; the hunks show that its line didn't
  change.
- **Positions** are counted as in "Story ordering: entry points, steps and
  via": 1-based lines at `\n` only, 0-based columns in UTF-16 code units,
  the same for an LF and a CRLF checkout. They are in `from`'s file on the
  use's side: on head `edge.from.filePath`; on base that file's base path.
  For a renamed file that is the `oldFilePath` on the file's `SymbolChange`
  and `MechanicalChange` entries, which all carry it; `from` itself may
  have no change (an unchanged caller in a moved file), so a consumer looks
  the path up by file, not by symbol.
- **Head before base.** An edge lists its uses in `from`'s head code; only
  when it has none there, its uses in base code; with neither, it has no
  entry. Before its head uses are read, `from` is walked on head if it
  exists there and no stage walked it (`graph-positions.ts`), so "none
  there" means its head TypeScript code doesn't make the edge, whatever
  else the run walked. Base uses are the ones the run's base walks
  recorded: `from` is never walked on base only for its uses, since that
  would add base uses to an edge head makes only in a template. Story
  order reads its side the same way.
- **Order.** Uses are unique by start and end, sorted by start, then end,
  line before column. Entries are one per edge, sorted as `ChangeGraph.edges`
  (`compareEdges`), and an entry's `edge` is the edge exactly as listed
  elsewhere in the Walkthrough, so a consumer matches it field by field.
- **No entry, never a guess:** an edge made only by a template binding,
  and a class's link to its template or styles, has no place in TypeScript
  code.
- **Story order** keeps using each `(from, to)` pair's earliest use
  (`callSites`). A type and a heritage entry now end at their name, but
  start where they did, so no position story order reads has moved.
- **Types.** `Side` and `SourcePosition` moved from the pipeline to
  `packages/core/src/types/`, since the Walkthrough now carries them.
- **Dotted names count as plain ones.** Whether a name is a `reference`
  depends on where the whole dotted name sits, so `ns.Base` and
  `inner.Deep` give the links plain `Base` gives: in a heritage entry
  (`extends ns.Base`, `implements ns.Base`) only the entry's `type-usage`,
  never a `reference` as well; after `typeof` a `reference`, as
  `typeof Base` gives. An instantiation expression (`make<string>`) is a
  value, so it is a `reference` too: only a heritage entry's name is not a
  value. This changes edges, not only uses: a dotted heritage name gave an
  extra `reference`, and a dotted `typeof` or a plain instantiation
  expression gave none. No fixture has any of these.

**Known limits:** a modified symbol is walked on head only, so a link its
change deleted has no use unless the symbol it led to was removed too.
Template uses come later (DT-023), so until then an edge that an inline
template also makes (the class is its `from`, and the two merge by key)
lists only its TypeScript uses. When the class's head code doesn't make it
but a base walk of the class found it (a template took over a call the
class made in base code), those are base uses in code head no longer has.
A heritage entry in parentheses (`extends (Base)`) is not a name, so it
gives a `reference` and no `type-usage`.
Each entry repeats its edge in full, so the JSON grows: 48–62% on six of
this repo's merges, about 62% of that growth from the repeated edges. Size
work is DT-020.
**Why:** while judging real changes (DT-008) the reviewer had to scan a
step's diff to find the code behind a link, most of all a link through
unchanged code, and couldn't tell when that code sits on an unchanged line;
a gap had the same problem. The uses are a table keyed by edge, not
positions on `Edge`, because several places merge edges by key and
positions there would overwrite each other. Base uses only for an edge
with none on head, so the list doesn't depend on which sides a run
happened to walk.
**Date:** 2026-12-20 (DT-021).
