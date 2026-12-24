import { isDeepStrictEqual } from 'node:util';
import {
  DiffLineMarker,
  Side,
  changedLineNumbers,
  type DiffHunk,
  type FileCode,
  type ReviewPackage,
  type SideCode,
} from '@diffthread/core';
import { codeFiles, type CodeFile, type CodeFiles } from '../../../web/src/model/code-files.js';
import type { CodeRow } from '../../../web/src/model/code-rows.js';
import { LineEnd } from '../../../web/src/model/line-ends.js';
import { reviewOf } from '../../../web/src/model/review.js';
import { symbolChanges } from './package-checks.js';

function withoutReturn(text: string | undefined): string | undefined {
  return text?.replace(/\r$/u, '');
}

function textOf(code: SideCode | undefined): string {
  return code !== undefined && 'text' in code ? code.text : '';
}

function linesOn(code: SideCode | undefined): string[] {
  const lines = textOf(code).split('\n');

  return lines.at(-1) === '' ? lines.slice(0, -1) : lines;
}

/** Whether a changed last line says that no line feed ends it, and no other line does. */
function isLastEndTold(code: SideCode | undefined, rows: readonly CodeRow[]): boolean {
  const isWithoutEnd = !['', '\n'].includes(textOf(code).slice(-1));
  const told = rows.filter(({ end }) => end?.now === LineEnd.none);
  const last = rows.at(-1);
  const expected = isWithoutEnd && last?.owner !== undefined ? [last] : [];

  return isDeepStrictEqual(told, expected);
}

function hunksIn({ walkthrough, setAside }: ReviewPackage): DiffHunk[] {
  return [
    ...symbolChanges(walkthrough).flatMap(({ hunks }) => hunks),
    ...walkthrough.mechanicalChanges.flatMap(({ hunks }) => hunks ?? []),
    ...setAside.flatMap((file) => ('hunks' in file ? file.hunks : [])),
  ];
}

/** Each side read back from the rows has to be that version of the file, line by line. */
function sidesMisread(source: FileCode, file: CodeFile): string[] {
  return Object.values(Side).flatMap((side) => {
    const rows = file.rows.filter((row) => row[side] !== undefined);
    const numbers = rows.map((row) => row[side]);
    const lines = linesOn(source[side]);
    const isRead =
      lines.length === rows.length &&
      numbers.every((number, index) => number === index + 1) &&
      rows.every(({ text }, index) => withoutReturn(text) === withoutReturn(lines[index])) &&
      isLastEndTold(source[side], rows);

    return isRead ? [] : [`${file.filePath}: ${side} is not the file`];
  });
}

function sourcesMisread({ sources }: ReviewPackage, files: CodeFiles): string[] {
  return sources.flatMap((source) => {
    const { repoId, base, head } = source;
    const filePath = head?.filePath ?? base?.filePath ?? '';
    const file = files.listedAs({ repoId, filePath });
    const isLeftOut = [base, head].some((code) => code !== undefined && 'leftOut' in code);

    if (file === undefined) {
      return [`${filePath}: no code`];
    }

    if (isLeftOut) {
      return file.limits.length > 0 ? [] : [`${filePath}: nothing says that its text is left out`];
    }

    return [
      ...file.limits.map(({ kind }) => `${filePath}: ${kind}`),
      ...sidesMisread(source, file),
    ];
  });
}

/** Every changed line of the package has to be a row with that text and with someone it belongs to. */
function changesMisread(hunks: readonly DiffHunk[], files: CodeFiles): string[] {
  return hunks.flatMap((hunk) => {
    const file = files.listedAs(hunk);
    const { base, head } = changedLineNumbers(hunk);
    const texts = (marker: DiffLineMarker): string[] =>
      hunk.lines.filter((line) => line.startsWith(marker)).map((line) => line.slice(1));
    const changed = [
      ...texts(DiffLineMarker.removed).map((text, index) => ({
        side: Side.base,
        line: base[index] ?? 0,
        text,
      })),
      ...texts(DiffLineMarker.added).map((text, index) => ({
        side: Side.head,
        line: head[index] ?? 0,
        text,
      })),
    ];

    return changed.flatMap(({ side, line, text }) => {
      const row = file?.rows[file.rowAt(side, line) ?? -1];
      const isRead = row?.owner !== undefined && withoutReturn(row.text) === withoutReturn(text);

      return isRead ? [] : [`${hunk.filePath}: ${side} line ${String(line)} is not a changed row`];
    });
  });
}

function rowsWronglyChanged(hunks: readonly DiffHunk[], files: CodeFiles): string[] {
  const changed = new Set(
    hunks.flatMap((hunk) => {
      const numbers = changedLineNumbers(hunk);

      return Object.values(Side).flatMap((side) =>
        numbers[side].map((line) => `${hunk.filePath}|${side}|${String(line)}`),
      );
    }),
  );

  return [...new Set(hunks.map((hunk) => files.listedAs(hunk)))].flatMap((file) =>
    (file?.rows ?? [])
      .filter(({ owner }) => owner !== undefined)
      .map((row) =>
        Object.values(Side).flatMap((side) => (row[side] === undefined ? [] : [side, row[side]])),
      )
      .map((place) => [file?.filePath, ...place].join('|'))
      .filter((key) => !changed.has(key))
      .map((key) => `${key} did not change`),
  );
}

/** What the page's code model gets wrong about a real package. */
export function pageCodeProblems(reviewPackage: ReviewPackage): string[] {
  const files = codeFiles(reviewPackage, reviewOf(reviewPackage));
  const hunks = hunksIn(reviewPackage);

  return [
    ...sourcesMisread(reviewPackage, files),
    ...changesMisread(hunks, files),
    ...rowsWronglyChanged(hunks, files),
  ];
}
