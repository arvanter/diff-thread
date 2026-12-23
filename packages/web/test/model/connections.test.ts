import { EdgeKind, Side, type EdgeUse, type Walkthrough } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { codeLinks } from '../../src/model/code-links.js';
import { connectionsOf, type Connection } from '../../src/model/connections.js';
import { storiesOf } from '../../src/model/stories.js';
import {
  added,
  call,
  fullStep,
  modified,
  removed,
  story,
  symbolAt,
  useAt,
  walkthroughOf,
} from '../helpers/review-package.js';

const pay = symbolAt('src/pay.ts', 'pay');
const send = symbolAt('src/send.ts', 'send');
const STORIES = [story(modified(pay), fullStep(modified(send), 1))];

function connectionsIn(parts: Partial<Walkthrough>): Connection[] {
  const walkthrough = walkthroughOf(parts);

  return connectionsOf(codeLinks(walkthrough, storiesOf(walkthrough.stories)));
}

const shortOf = ({ from, to, isOldUse }: Connection): string =>
  [from.symbol.qualifiedName, isOldUse ? '-' : '>', to.symbol.qualifiedName].join(' ');

const placeTexts = (found: readonly Connection[]): string[][] =>
  found.map(({ places }) =>
    places.map(
      ({ spot: { side, filePath, start, end } }) =>
        `${side} ${filePath} ${String(start.line)}:${String(start.column)}-${String(end.column)}`,
    ),
  );

type Columns = readonly [start: number, end: number];

const at = (line: number, [column, end]: Columns, extra: Partial<EdgeUse> = {}): EdgeUse => ({
  ...useAt(line),
  start: { line, column },
  end: { line, column: end },
  ...extra,
});

const CLOSE_PLACES = [
  {
    what: 'the place that ends on an earlier line',
    first: at(7, [4, 9]),
    second: at(7, [4, 2], { end: { line: 8, column: 2 } }),
  },
  {
    what: 'the exact one of two places with the same start and end',
    first: at(7, [4, 9]),
    second: at(7, [4, 9], { exact: false }),
  },
];

describe('connectionsOf', () => {
  it('has two pieces of code once in each direction, with all places of all kinds of use', () => {
    const found = connectionsIn({
      stories: STORIES,
      edgeUses: [
        { edge: { ...call(pay, send), kind: EdgeKind.typeUsage }, uses: [useAt(9), useAt(4)] },
        { edge: call(send, pay), uses: [useAt(2)] },
        { edge: call(pay, send), uses: [useAt(4), useAt(6)] },
      ],
    });

    expect(found.map(shortOf)).toEqual(['pay > send', 'send > pay']);
    expect(found.map(({ places }) => places.map(({ kinds }) => kinds))).toEqual([
      [[EdgeKind.call, EdgeKind.typeUsage], [EdgeKind.call], [EdgeKind.typeUsage]],
      [[EdgeKind.call]],
    ]);
  });

  it('is an old one only when all its uses are in the old code', () => {
    const old = { side: Side.base };
    const found = connectionsIn({
      stories: STORIES,
      edgeUses: [
        { edge: call(pay, send), uses: [useAt(4, old)] },
        { edge: { ...call(pay, send), kind: EdgeKind.typeUsage }, uses: [useAt(2)] },
        { edge: call(send, pay), uses: [useAt(4, old)] },
      ],
    });

    expect(found.map(shortOf)).toEqual(['pay > send', 'send - pay']);
  });

  it('has the places as they are read: the new code, its own file, and from top to bottom', () => {
    const found = connectionsIn({
      stories: [
        story({ ...modified(pay), oldFilePath: 'src/was.ts' }, fullStep(modified(send), 1)),
      ],
      edgeUses: [
        {
          edge: { ...call(pay, send), kind: EdgeKind.typeUsage },
          uses: [
            useAt(1, { side: Side.base, filePath: 'src/a.html' }),
            useAt(5, { side: Side.base }),
          ],
        },
        {
          edge: call(pay, send),
          uses: [
            useAt(3, { filePath: 'src/b.html' }),
            useAt(8, { filePath: 'src/a.html' }),
            at(7, [4, 9]),
            at(7, [1, 9]),
            at(7, [4, 6]),
            at(6, [4, 9]),
          ],
        },
      ],
    });

    expect(placeTexts(found)).toEqual([
      [
        'head src/pay.ts 6:4-9',
        'head src/pay.ts 7:1-9',
        'head src/pay.ts 7:4-6',
        'head src/pay.ts 7:4-9',
        'head src/a.html 8:2-8',
        'head src/b.html 3:2-8',
        'base src/was.ts 5:2-8',
        'base src/a.html 1:2-8',
      ],
    ]);
  });

  it.each(CLOSE_PLACES)('has $what first, whichever is listed first', ({ first, second }) => {
    for (const uses of [
      [first, second],
      [second, first],
    ]) {
      const [found] = connectionsIn({
        stories: STORIES,
        edgeUses: uses.map((use, index) => ({
          edge: {
            ...call(pay, send),
            kind: index === 0 ? EdgeKind.reference : EdgeKind.typeUsage,
          },
          uses: [use],
        })),
      });

      expect(found?.places.map(({ spot }) => [spot.end.line, spot.isExact])).toEqual(
        [first, second].map(({ end, exact }) => [end.line, exact !== false]),
      );
    }
  });

  it('keeps the removed and the added code of one name apart', () => {
    const found = connectionsIn({
      stories: [story(added(pay), fullStep(removed(pay), 1), fullStep(modified(send), 1))],
      edgeUses: [
        { edge: call(pay, send), uses: [useAt(4)] },
        { edge: call(pay, send), uses: [useAt(4, { side: Side.base })] },
      ],
    });

    expect(found.map(shortOf)).toEqual(['pay > send', 'pay - send']);
    expect(found.map(({ from }) => from.piece?.change.change)).toEqual(['added', 'removed']);
  });

  it('has no place when none is known', () => {
    const found = connectionsIn({
      stories: STORIES,
      edgeUses: [{ edge: call(pay, send), uses: [] }],
    });

    expect(found.map(({ from, places }) => [from.symbol.qualifiedName, places])).toEqual([
      ['send', []],
    ]);
  });
});
