import {
  FactKind,
  FrontierReason,
  Side,
  UnresolvedReason,
  type CodeRange,
  type ReviewPackage,
  type SymbolId,
  type SymbolRanges,
} from '@diffthread/core/types';
import { markedFile } from './marked-file.js';
import {
  added,
  call,
  fullStep,
  gap,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
  unchanged,
  useAt,
} from './review-package.js';

const payFile = markedFile('src/pay.ts', [
  ' // payments',
  ' export function pay(amount) {',
  '-  return send(amount);',
  '+  log(amount);',
  '+  return gateway.send(amount);',
  ' }',
  ' ',
  ' export function refund() {',
  '-  return fee();',
  '+  return pay(-1);',
  ' }',
]);

const logFile = markedFile('src/log.ts', [
  '+export function log(value) {',
  '+  console.info(value, now());',
  '+}',
]);

const clockFile = markedFile('src/clock.ts', [
  ' export function now() {',
  '   return tick();',
  ' }',
  ' ',
  ' function tick() {',
  '-  return 1;',
  '+  return now() + 1;',
  ' }',
]);

const feeFile = markedFile('src/fee.ts', ['-export const fee = () => 3;']);

const mainFile = markedFile('src/main.ts', [' import "./pay";', ' ', ' pay(1);']);

export const pay = symbolAt('src/pay.ts', 'pay');
export const refund = symbolAt('src/pay.ts', 'refund');
export const log = symbolAt('src/log.ts', 'log');
export const now = symbolAt('src/clock.ts', 'now');
export const tick = symbolAt('src/clock.ts', 'tick');
export const fee = symbolAt('src/fee.ts', 'fee');
export const main = symbolAt('src/main.ts', 'main');

type Lines = [startLine: number, endLine: number];

function rangeOf({ filePath }: SymbolId, side: Side, [startLine, endLine]: Lines): CodeRange {
  return { side, filePath, startLine, endLine };
}

export function onBothSides(symbol: SymbolId, base: Lines, head = base): SymbolRanges {
  return {
    symbol,
    ranges: [rangeOf(symbol, Side.base, base), rangeOf(symbol, Side.head, head)],
  };
}

/**
 * Story 1 is `pay`, which uses `log`, which uses `tick` through the unchanged `now`; `tick` uses
 * `now` as well. Story 2 is `refund`, which uses `pay`, and used `fee` before that was removed.
 */
export function smallChange(): ReviewPackage {
  return packageOf(
    {
      stories: [
        story(modified(pay, payFile.hunk(2, 4)), fullStep(added(log, logFile.hunk()), 1), {
          ...fullStep(modified(tick, clockFile.hunk(5, 6)), 2),
          via: [now],
        }),
        story(
          modified(refund, payFile.hunk(8, 9)),
          sharedStep(pay, 0),
          fullStep(removed(fee, feeFile.hunk()), 1),
        ),
      ],
      edgeUses: [
        { edge: call(pay, log), uses: [useAt(3)] },
        {
          edge: gap(pay, 'gateway.send(...)', UnresolvedReason.callbackParameter),
          uses: [useAt(4, { start: { line: 4, column: 9 }, end: { line: 4, column: 21 } })],
        },
        { edge: call(log, now), uses: [useAt(2)] },
        { edge: call(now, tick), uses: [useAt(2)] },
        { edge: call(tick, now), uses: [useAt(6)] },
        { edge: call(refund, pay), uses: [useAt(8)] },
        { edge: call(refund, fee), uses: [useAt(7, { side: Side.base })] },
        { edge: call(main, pay), uses: [useAt(3)] },
      ],
      facts: [
        { kind: FactKind.callersNotUpdated, symbol: pay },
        { kind: FactKind.circularDependency, from: now, to: tick, path: [tick, now, tick] },
        { kind: FactKind.gap, symbol: pay },
        { kind: FactKind.widelyUsed, symbol: log, users: 12 },
      ],
      symbolRanges: [
        onBothSides(now, [1, 3]),
        onBothSides(tick, [5, 7]),
        { symbol: fee, ranges: [rangeOf(fee, Side.base, [1, 1])] },
        { symbol: log, ranges: [rangeOf(log, Side.head, [1, 3])] },
        onBothSides(main, [3, 3]),
        onBothSides(pay, [2, 4], [2, 5]),
        onBothSides(refund, [6, 8], [7, 9]),
      ],
      context: {
        symbols: [unchanged(now, 1), unchanged(main, 3)],
        edges: [],
        frontier: [
          { symbol: pay, reasons: [FrontierReason.callerCap], line: 2, hiddenCallers: 7 },
          { symbol: now, reasons: [FrontierReason.depthLimit], line: 1 },
        ],
      },
    },
    { sources: [payFile, logFile, clockFile, feeFile, mainFile].map(({ source }) => source) },
  );
}
