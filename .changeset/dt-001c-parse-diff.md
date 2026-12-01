---
'@diffthread/core': minor
'@diffthread/vcs-git': patch
---

Implement `parseDiff`, which turns the adapter's git-style extended unified diff into a complete, deterministically ordered `FileDiff[]`.

- Reads the extended headers itself (new/deleted file mode, rename from/to, binary, mode changes, C-quoted paths). jsdiff parses only the hunk bodies.
- Pure renames, binaries, empty files and mode-only changes are kept, with zero hunks.
- `\ No newline at end of file` markers become `oldNoNewlineAtEnd`/`newNoNewlineAtEnd`. Start lines keep unified-diff semantics, so an empty side starts at 0.
- Files are sorted by path by code point, independent of input order. Hunks are sorted by position.
- Input outside the adapter contract (copy headers, unknown headers, hunk counts that don't match) throws an exported `DiffParseError` carrying the file path and input line. Nothing is dropped silently.

`@diffthread/vcs-git`: `getUnifiedDiff` rejects a diff in which a changed file's path is not valid UTF-8 with a `GitError`, instead of replacing the bytes with U+FFFD, which could merge two different paths into one. File contents are not checked.
