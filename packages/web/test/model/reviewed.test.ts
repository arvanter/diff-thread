import { describe, expect, it } from 'vitest';
import { reviewOf } from '../../src/model/review.js';
import {
  NOTHING_REVIEWED,
  getChangedPieces,
  countLeft,
  countReviewed,
  markReviewed,
  toggleAll,
  toggleReviewed,
} from '../../src/model/reviewed.js';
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
  unchanged,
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

/** The file has `sent`, then the old `gone`, the unchanged `kept`, and `last`, which it leads to. */
const review = reviewOf(
  packageOf({
    stories: [
      story(
        modified(symbolAt('src/mail.ts', 'sent')),
        fullStep(removed(symbolAt('src/mail.ts', 'gone')), 1),
        fullStep(modified(symbolAt('src/other.ts', 'other')), 1),
        {
          ...fullStep(modified(symbolAt('src/mail.ts', 'last')), 2),
          via: [symbolAt('src/mail.ts', 'kept')],
        },
      ),
    ],
    context: {
      symbols: [unchanged(symbolAt('src/mail.ts', 'kept'), 3)],
      edges: [],
      frontier: [],
    },
  }),
);
const cardsIn = (path: string): typeof review.cards =>
  review.cards.filter(({ filePath }) => filePath === path);
const inMail = getChangedPieces(cardsIn('src/mail.ts'));
const [other] = getChangedPieces(cardsIn('src/other.ts'));

describe('the changed cards of a file', () => {
  it('are the changed and removed ones in reading order, without the unchanged ones', () => {
    expect(cardsIn('src/mail.ts').map(({ node }) => node.code.symbol.qualifiedName)).toContain(
      'kept',
    );
    expect(inMail.map(({ change }) => change.symbol.qualifiedName)).toEqual([
      'sent',
      'gone',
      'last',
    ]);
    expect(
      getChangedPieces(cardsIn('src/mail.ts').filter(({ node }) => node.code.piece === undefined)),
    ).toEqual([]);
  });

  it('are all marked at once while any is not, and else all lose their mark', () => {
    const some = new Set(inMail.slice(0, 1));

    expect([...toggleAll(NOTHING_REVIEWED, inMail)]).toEqual(inMail);
    expect(countReviewed(inMail, toggleAll(some, inMail))).toEqual({ count: 3, all: 3 });
    expect(toggleAll(new Set(inMail), inMail).size).toBe(0);
    expect(some.size).toBe(1);
  });

  it('leave the marks of other files as they are', () => {
    const before = new Set(other === undefined ? [] : [other]);

    expect(before.size).toBe(1);
    expect([...toggleAll(toggleAll(before, inMail), inMail)]).toEqual([other]);
  });
});

describe('going on', () => {
  it('marks a piece, and never takes its mark away', () => {
    const [first] = inMail;

    if (first === undefined) {
      throw new Error('no piece');
    }

    const once = markReviewed(NOTHING_REVIEWED, first);

    expect([...once]).toEqual([first]);
    expect([...markReviewed(once, first)]).toEqual([first]);
    expect(NOTHING_REVIEWED.size).toBe(0);
  });

  it('counts how many are left in the whole change', () => {
    expect(countLeft(review, NOTHING_REVIEWED)).toBe(4);
    expect(countLeft(review, new Set(inMail))).toBe(1);
  });
});
