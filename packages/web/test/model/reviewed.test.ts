import { describe, expect, it } from 'vitest';
import { reviewOf } from '../../src/model/review.js';
import { NOTHING_REVIEWED, countReviewed, toggleReviewed } from '../../src/model/reviewed.js';
import type { Piece } from '../../src/model/stories.js';
import {
  added,
  fullStep,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
} from '../helpers/review-package.js';

const pay = symbolAt('src/pay.ts', 'pay');
const log = symbolAt('src/log.ts', 'log');

/** Story 1 is `pay` and `log`; story 2 the old `pay`, and it uses `log`. */
const { stories } = reviewOf(
  packageOf({
    stories: [
      story(added(pay), fullStep(modified(log), 1)),
      story(removed(pay), sharedStep(log, 0)),
    ],
  }),
);

const all = stories.flatMap(({ pieces }) => pieces);

function marked(...indexes: number[]): ReadonlySet<Piece> {
  return indexes.reduce((reviewed: ReadonlySet<Piece>, index) => {
    const piece = all[index];

    return piece === undefined ? reviewed : toggleReviewed(reviewed, piece);
  }, NOTHING_REVIEWED);
}

describe('reviewed pieces', () => {
  it('are marked and unmarked one by one, and leave the marks from before as they were', () => {
    const one = marked(0);

    expect([...one]).toEqual([all[0]]);
    expect([...marked(0, 1)]).toEqual([all[0], all[1]]);
    expect([...marked(0, 1, 0)]).toEqual([all[1]]);
    expect(NOTHING_REVIEWED.size).toBe(0);
    expect(one.size).toBe(1);
  });

  it('are told apart when the old and the new code have the same name', () => {
    expect(marked(0).has(all[2] ?? ({} as Piece))).toBe(false);
    expect(marked(0, 2).size).toBe(2);
  });

  it('are counted in the story that shows them, and not where another story uses them', () => {
    const reviewed = marked(1, 2);

    expect(stories.map(({ pieces }) => countReviewed(pieces, reviewed))).toEqual([
      { count: 1, all: 2 },
      { count: 1, all: 1 },
    ]);
    expect(countReviewed(all, reviewed)).toEqual({ count: 2, all: 3 });
    expect(countReviewed(all, NOTHING_REVIEWED)).toEqual({ count: 0, all: 3 });
  });
});
