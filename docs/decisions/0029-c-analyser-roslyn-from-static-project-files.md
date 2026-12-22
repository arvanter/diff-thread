# C# analyser: Roslyn from static project files

- **Status:** Accepted
- **Date:** 2026-12-02 (DT-002).

## Context and Problem Statement

**Why:** on a legacy .NET Framework repo it lost 1 of 101,237 name
references against the build, loaded base and head in under 4 s at 520 MB,
and searched references in 0.4 ms median. MSBuild evaluation would run
repo-defined code on the reviewer's machine (DT-002, Q8). SDK-style C# is
not yet measured.

## Considered Options

Not recorded.

## Decision Outcome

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
