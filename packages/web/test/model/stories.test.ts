import { describe, expect, it } from 'vitest';
import { storiesOf } from '../../src/model/stories.js';
import {
  added,
  fullStep,
  hunkOf,
  modified,
  removed,
  sharedStep,
  story,
  symbolAt,
} from '../helpers/review-package.js';

const FILE = 'src/orders.ts';
const create = symbolAt(FILE, 'create');
const refund = symbolAt(FILE, 'refund');
const money = symbolAt(FILE, 'Money');
const report = symbolAt(FILE, 'report');

describe('storiesOf', () => {
  it('numbers the stories from 1 and lists the pieces each shows in full, in order', () => {
    const found = storiesOf([
      story(modified(create), sharedStep(money, 1), fullStep(modified(refund), 1)),
      story(modified(money)),
    ]);

    expect(
      found.map(({ number, pieces }) => [
        number,
        pieces.map((piece) => [piece.change.symbol.qualifiedName, piece.storyNumber]),
      ]),
    ).toEqual([
      [
        1,
        [
          ['create', 1],
          ['refund', 1],
        ],
      ],
      [2, [['Money', 2]]],
    ]);
  });

  it('counts the lines each piece adds and removes, over all its hunks, and adds them up per story', () => {
    const [found] = storiesOf([
      story(
        modified(create, hunkOf(FILE, 3, 1), hunkOf(FILE, 2, 4)),
        fullStep(added(refund, hunkOf(FILE, 7, 0)), 1),
      ),
    ]);

    expect(found?.pieces.map(({ lines }) => lines)).toEqual([
      { added: 5, removed: 5 },
      { added: 7, removed: 0 },
    ]);
    expect(found?.lines).toEqual({ added: 12, removed: 5 });
  });

  it('places a removed piece in the old code, also next to an added one of the same name', () => {
    const [found] = storiesOf([
      story(
        { ...removed(create), line: 3, oldFilePath: 'src/old.ts' },
        fullStep({ ...added(create), line: 30 }, 1),
      ),
    ]);

    expect(found?.pieces.map((piece) => piece.place)).toEqual([
      { filePath: 'src/old.ts', line: 3, isOldCode: true },
      { filePath: FILE, line: 30, isOldCode: false },
    ]);
  });

  it('says which stories each one leads into and which use its pieces, once each, in number order', () => {
    const found = storiesOf([
      story(modified(create), sharedStep(report, 3), sharedStep(money, 1), sharedStep(money, 1)),
      story(modified(money)),
      story(modified(refund), sharedStep(money, 1)),
      story(modified(report), sharedStep(money, 1)),
    ]);

    expect(found.map(({ leadsInto, usedBy }) => ({ leadsInto, usedBy }))).toEqual([
      { leadsInto: [2, 4], usedBy: [] },
      { leadsInto: [], usedBy: [1, 3, 4] },
      { leadsInto: [2], usedBy: [] },
      { leadsInto: [2], usedBy: [1] },
    ]);
  });

  it('does not take a story that shows no piece of code in full', () => {
    const empty = { entryPoint: money, steps: [sharedStep(money, 0)] };

    expect(() => storiesOf([story(modified(create)), empty])).toThrow(
      'Story 2 shows no piece of code in full',
    );
  });
});
