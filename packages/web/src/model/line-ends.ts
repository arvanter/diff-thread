import { DiffLineMarker, type DiffHunk } from '@diffthread/core/types';
import { lookupBy } from './collections.js';

export const LineEnd = { unix: 'unix', windows: 'windows', none: 'none' } as const;

export type LineEnd = (typeof LineEnd)[keyof typeof LineEnd];

export interface TextLine {
  /** Without its line end. */
  text: string;
  end: LineEnd;
}

function lineOf(text: string): TextLine {
  return text.endsWith('\r')
    ? { text: text.slice(0, -1), end: LineEnd.windows }
    : { text, end: LineEnd.unix };
}

export function linesOf(text: string): TextLine[] {
  const parts = text.split('\n');
  const last = parts.pop() ?? '';

  return [...parts.map(lineOf), ...(last === '' ? [] : [{ text: last, end: LineEnd.none }])];
}

export function linesOfHunk({ lines, oldNoNewlineAtEnd, newNoNewlineAtEnd }: DiffHunk): TextLine[] {
  const lastWithout = (marker: DiffLineMarker): number =>
    lines.map((line) => !line.startsWith(marker)).lastIndexOf(true);
  const withoutEnd = [
    ...(oldNoNewlineAtEnd ? [lastWithout(DiffLineMarker.added)] : []),
    ...(newNoNewlineAtEnd ? [lastWithout(DiffLineMarker.removed)] : []),
  ];

  return lines.map((line, index) =>
    withoutEnd.includes(index) ? { text: line.slice(1), end: LineEnd.none } : lineOf(line.slice(1)),
  );
}

/**
 * For each added line, how it ended before, where it is a removed line with another end. A text that
 * is there more often on one side could be any of its lines, so nothing is told of it.
 */
export function endsBefore(
  removed: readonly TextLine[],
  added: readonly TextLine[],
): (LineEnd | undefined)[] {
  const removedWith = lookupBy(removed, ({ text }) => text);
  const addedWith = lookupBy(added, ({ text }) => text);

  const used = new Map<string, number>();

  return added.map(({ text, end }) => {
    const index = used.get(text) ?? 0;
    const lines = removedWith(text);
    const before = lines.length === addedWith(text).length ? lines[index]?.end : undefined;

    used.set(text, index + 1);

    return before === end ? undefined : before;
  });
}
