import { EdgeKind, Side, UnresolvedReason } from '@diffthread/core/types';
import type { GapMark } from '../../src/model/gap-marks.js';
import { symbolAt } from './review-package.js';

const NOWHERE = { line: 1, column: 0 };

/** A gap whose code does not matter. */
export function gapIn({
  row,
  text = 'x.log(...)',
  side = Side.head,
}: {
  row: number;
  text?: string;
  side?: Side;
}): GapMark {
  const symbol = symbolAt('src/pay.ts', 'pay');
  const spot = { side, filePath: symbol.filePath, start: NOWHERE, end: NOWHERE, isExact: true };
  const place = { filePath: symbol.filePath, isOldCode: false };

  return {
    gap: { text, kind: EdgeKind.call, code: { symbol, place }, places: [], spots: [spot] },
    reason: UnresolvedReason.interfaceMember,
    spot,
    row,
  };
}
