# Archived decisions

A record moves here only when every part of it has been superseded. A
record that still has a part that holds stays in `docs/decisions/` and in
the [index](../../DECISIONS.md). The workflow commands read the archive
only when the work is about a decision's history. The rules are in
[0083 Decisions: one MADR record each, with an index and an archive](../0083-decisions-one-madr-record-each-with-an-index-and-an-archive.md).

## How to archive a record

1. Move the file from `docs/decisions/` into this folder, keeping its name.
2. Set its status to `Superseded by` with a link to the record that replaced its last part that held and a short description of what replaced it. Its `Partly superseded by` lines stay. The record that replaced it has a `Supersedes part of` line, or `Supersedes` when it replaced the whole record at once. Change nothing else in it except the link paths in step 3.
3. Update its own relative links, which now start with `../`, and every link to it, wherever it is: other records, the index and files outside `docs/decisions/`. A link's path is the only part of another record that changes.
4. Move its line from the index to the list below, with a link to the record and a link to what replaced it.

## Archived records

No record is archived yet.
