import { DiffLineMarker } from '@diffthread/core/types';
import type { OpenedPart } from '../../src/code/shown-rows.js';
import type { CodeFile } from '../../src/model/code-files.js';
import type { CodeRow } from '../../src/model/code-rows.js';
import type { LineOwner } from '../../src/model/line-owners.js';
import type { RowRun } from '../../src/model/row-runs.js';
import { REPO } from './review-package.js';

export interface MarkedLine {
  marker: DiffLineMarker;
  owner?: LineOwner;
  /** Its index when left out. */
  text?: string;
}

export function line(marker: DiffLineMarker, text: string, owner?: LineOwner): MarkedLine {
  return { marker, text, ...(owner === undefined ? {} : { owner }) };
}

export function lines(
  count: number,
  marker: DiffLineMarker = DiffLineMarker.unchanged,
  owner?: LineOwner,
): MarkedLine[] {
  return Array.from({ length: count }, () => ({
    marker,
    ...(owner === undefined ? {} : { owner }),
  }));
}

export function run(first: number, last: number): RowRun {
  return { first, last };
}

/** A file of these lines, numbered on each side. */
export function fileOf(...marked: readonly MarkedLine[]): CodeFile {
  let base = 0;
  let head = 0;

  const rows = marked.map(({ marker, owner, text }, index): CodeRow => {
    const isOnBase = marker !== DiffLineMarker.added;
    const isOnHead = marker !== DiffLineMarker.removed;

    base += isOnBase ? 1 : 0;
    head += isOnHead ? 1 : 0;

    return {
      ...(isOnBase ? { base } : {}),
      ...(isOnHead ? { head } : {}),
      text: text ?? String(index),
      ...(owner === undefined ? {} : { owner }),
    };
  });

  return {
    repoId: REPO,
    filePath: 'src/pay.ts',
    rows,
    limits: [],
    mayGoOn: false,
    rowAt: (side, line) => {
      const index = rows.findIndex((row) => row[side] === line);

      return index === -1 ? undefined : index;
    },
  };
}

/** All of a file of these lines, as code that is open. */
export function partOf(marked: readonly MarkedLine[], rest: Partial<OpenedPart> = {}): OpenedPart {
  return {
    file: fileOf(...marked),
    runs: marked.length === 0 ? [] : [run(0, marked.length - 1)],
    gaps: [],
    ...rest,
  };
}
