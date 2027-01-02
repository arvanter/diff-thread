import { FactKind } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { CardMode } from '../../src/map/card-text.js';
import {
  leaveGroups,
  Arrival,
  arrive,
  cardOf,
  clearPicked,
  closeAll,
  comeBack,
  firstMapState,
  follow,
  goOn,
  goTo,
  MapKind,
  type MapState,
  openAll,
  pick,
  showFact,
  spotOf,
  toggleFact,
  toggleOthers,
  togglePath,
  toggleStory,
} from '../../src/map/map-state.js';
import { PickedKind, type Picked } from '../../src/model/paths.js';
import { reviewOf, type Review } from '../../src/model/review.js';
import type { ReviewStory } from '../../src/model/stories.js';
import { linkedFiles } from '../helpers/linked-files.js';
import {
  fullStep,
  modified,
  packageOf,
  sharedStep,
  story,
  symbolAt,
} from '../helpers/review-package.js';

const at = (name: string) => modified(symbolAt('src/a.ts', name));

function reviewWith(pieceCount: number): Review {
  const more = Array.from({ length: pieceCount - 2 }, (_, index) =>
    fullStep(at(`more${String(index)}`), 1),
  );

  return reviewOf(packageOf({ stories: [story(at('first'), ...more), story(at('second'))] }));
}

/** By story, which only these show. */
const OPEN = leaveGroups(firstMapState(reviewWith(5)));
const CLOSED = leaveGroups(firstMapState(reviewWith(21)));

const openIn = ({ openStories }: MapState): number[] =>
  [...openStories].sort((left, right) => left - right);

describe('a link that is picked again', () => {
  const [from, to] = reviewWith(5).trees.flatMap(({ nodes }) => nodes.map(({ code }) => code));

  if (from === undefined || to === undefined) {
    throw new Error('The review has no two cards.');
  }

  it('leaves the map as it is, and so isn’t drawn again', () => {
    const state = pick(OPEN, { kind: PickedKind.link, from, to });

    expect(pick(state, { kind: PickedKind.link, from, to })).toBe(state);
    expect(pick(state, { kind: PickedKind.link, from: to, to: from })).not.toBe(state);
    expect(pick(state, { kind: PickedKind.link, from, to: from })).not.toBe(state);
    expect(pick(state, { kind: PickedKind.code, code: from })).not.toBe(state);
  });

  it('holds for the same code too, also when another list names it', () => {
    const state = pick(OPEN, { kind: PickedKind.code, code: from });

    expect(pick(state, { kind: PickedKind.code, code: { ...from } })).toBe(state);
    expect(pick(state, { kind: PickedKind.code, code: to })).not.toBe(state);
  });
});

describe('a box, a file and a line that are picked again', () => {
  const { groups, links } = reviewOf(
    linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1', 'a/a2 > b/b1', 'b/b1 > c/c1'),
  ).groupedFiles;

  const twoOf = <T>(items: readonly T[] = []): [T, T] => {
    const [first, second] = items;

    if (first === undefined || second === undefined) {
      throw new Error('The review has too few boxes or lines.');
    }

    return [first, second];
  };

  const [group, otherGroup] = twoOf(groups);
  const [file, otherFile] = twoOf(groups.flatMap(({ files }) => files));
  const [line, otherLine] = twoOf(links);
  const [only, other] = twoOf(line.toSecond);

  const picks: { what: string; picked: Picked; others: Picked[] }[] = [
    {
      what: 'a box',
      picked: { kind: PickedKind.group, group },
      others: [
        { kind: PickedKind.group, group: otherGroup },
        { kind: PickedKind.file, file },
      ],
    },
    {
      what: 'a file',
      picked: { kind: PickedKind.file, file },
      others: [
        { kind: PickedKind.file, file: otherFile },
        { kind: PickedKind.group, group },
      ],
    },
    {
      what: 'a line',
      picked: { kind: PickedKind.groups, line },
      others: [
        { kind: PickedKind.groups, line: otherLine },
        { kind: PickedKind.groups, line, only },
      ],
    },
    {
      what: 'one link of a line',
      picked: { kind: PickedKind.groups, line, only },
      others: [
        { kind: PickedKind.groups, line, only: other },
        { kind: PickedKind.groups, line },
      ],
    },
  ];

  it.each(picks)('leave the map as it is: $what', ({ picked, others }) => {
    const state = pick(OPEN, picked);

    expect(pick(state, { ...picked })).toBe(state);

    for (const next of others) {
      expect(pick(state, next)).not.toBe(state);
      expect(pick(state, next).picked).toBe(next);
    }
  });
});

describe('the map at first', () => {
  it('has every story open up to 20 changed pieces, and none above', () => {
    expect(openIn(firstMapState(reviewWith(20)))).toEqual([1, 2]);
    expect(openIn(firstMapState(reviewWith(21)))).toEqual([]);
  });

  it('has boxes of files and compact cards, all of them lit, and nowhere to go', () => {
    expect(firstMapState(reviewWith(5))).toEqual({
      shown: MapKind.group,
      openStories: new Set([1, 2]),
      mode: CardMode.compact,
      areOthersShown: false,
    });
  });
});

describe('what the reviewer chooses on the map', () => {
  it('opens and closes one story, or all', () => {
    expect(openIn(toggleStory(CLOSED, 2))).toEqual([2]);
    expect(openIn(toggleStory(toggleStory(CLOSED, 2), 1))).toEqual([1, 2]);
    expect(openIn(toggleStory(OPEN, 1))).toEqual([2]);
    expect(openIn(openAll(CLOSED, reviewWith(21).stories))).toEqual([1, 2]);
    expect(openIn(closeAll(OPEN))).toEqual([]);
  });

  it('shows one kind of fact, and everything again when it is picked a second time', () => {
    const one = toggleFact(OPEN, FactKind.gap);

    expect(one.shownFact).toBe('gap');
    expect(toggleFact(one, FactKind.widelyUsed).shownFact).toBe('widely-used');
    expect(toggleFact(one, FactKind.gap)).toEqual(OPEN);
  });

  it('keeps showing a fact that is asked for twice from the overview', () => {
    const one = showFact(OPEN, FactKind.gap);

    expect(one.shownFact).toBe('gap');
    expect(showFact(one, FactKind.gap)).toEqual(one);
  });

  it('switches the other links on and off', () => {
    expect(toggleOthers(OPEN).areOthersShown).toBe(true);
    expect(toggleOthers(toggleOthers(OPEN))).toEqual(OPEN);
  });

  it('goes to a story or a card in it, which opens the story, until it gets there', () => {
    const going = goTo(CLOSED, { story: 2, card: '2-0' });

    expect(openIn(going)).toEqual([2]);
    expect(going.target).toEqual({ story: 2, card: '2-0' });
    expect(goTo(going, { story: 1 }).target).toEqual({ story: 1 });
    expect(openIn(goTo(OPEN, { story: 2 }))).toEqual([1, 2]);
    expect(arrive(goTo(OPEN, { story: 2 }))).toEqual(OPEN);
  });

  it('follows the open code to its card, which opens the story, without the focus', () => {
    const following = follow(CLOSED, { story: 2, card: '2-0' });

    expect(openIn(following)).toEqual([2]);
    expect(following.target).toEqual({ story: 2, card: '2-0' });
    expect(following.arrival).toBe(Arrival.follow);
    expect(goTo(following, { story: 1 }).arrival).toBe(Arrival.visit);
    expect(arrive(follow(OPEN, { story: 2, card: '2-0' }))).toEqual(OPEN);
  });

  it('goes on to the card that comes next, which has a way of its own to arrive', () => {
    const next = goOn(CLOSED, { story: 2, card: '2-0' });

    expect(next).toEqual({ ...follow(CLOSED, { story: 2, card: '2-0' }), arrival: Arrival.goOn });
    expect(Arrival.goOn).not.toBe(Arrival.follow);
    expect(arrive(goOn(OPEN, { story: 2, card: '2-0' }))).toEqual(OPEN);
  });

  it('comes back to a card without opening its story again', () => {
    const back = comeBack(CLOSED, { story: 2, card: '2-0' });

    expect(openIn(back)).toEqual([]);
    expect(back.target).toEqual({ story: 2, card: '2-0' });
    expect(back.arrival).toBe(Arrival.comeBack);
    expect(arrive(back)).toEqual(CLOSED);
  });

  it('keeps the shown fact when it goes to a card', () => {
    expect(goTo(showFact(OPEN, FactKind.gap), { story: 1 }).shownFact).toBe('gap');
  });
});

describe('what the reviewer follows on the map', () => {
  const storyAt = (index: number): ReviewStory => {
    const found = reviewWith(5).stories[index];

    if (found === undefined) {
      throw new Error('There is no such story.');
    }

    return found;
  };

  const first: Picked = { kind: PickedKind.story, story: storyAt(0) };
  const second = storyAt(1);

  it('is one thing at a time, until it is cleared', () => {
    const other: Picked = { kind: PickedKind.story, story: second };
    const state = pick(pick(OPEN, first), other);

    expect(state.picked).toBe(other);
    expect(clearPicked(state)).toEqual(OPEN);
    expect(clearPicked(OPEN)).toBe(OPEN);
  });

  it('is a story that its button opens, and lets go when it is pressed again', () => {
    const state = togglePath(CLOSED, second);

    expect(state.picked).toEqual({ kind: PickedKind.story, story: second });
    expect(openIn(state)).toEqual([2]);
    expect(togglePath(state, second)).toEqual({ ...CLOSED, openStories: new Set([2]) });
    expect(togglePath(pick(OPEN, first), second).picked).toEqual({
      kind: PickedKind.story,
      story: second,
    });
  });

  it('gives way to a kind of fact that is asked for, and stays when that is let go', () => {
    const state = pick(showFact(OPEN, FactKind.gap), first);

    expect(state.shownFact).toBe('gap');
    expect(toggleFact(state, FactKind.gap)).toEqual({ ...OPEN, picked: first });
    expect(toggleFact(state, FactKind.widelyUsed)).toEqual(showFact(OPEN, FactKind.widelyUsed));
    expect(showFact(state, FactKind.gap)).toEqual(showFact(OPEN, FactKind.gap));
  });

  it('stays when stories, cards and other links change', () => {
    const state = pick(OPEN, first);

    expect(toggleOthers(toggleStory(closeAll(state), 1)).picked).toBe(first);
    expect(goTo(state, { story: 2 }).picked).toBe(first);
  });
});

describe('the place of a piece of code', () => {
  it('is its card, also when a story before it has a tag for it', () => {
    const { stories, trees } = reviewOf(
      packageOf({
        stories: [
          story(at('a'), sharedStep(symbolAt('src/a.ts', 'c'), 1)),
          story(at('b'), fullStep(at('c'), 1)),
        ],
      }),
    );
    const piece = stories[1]?.pieces[1];

    expect(piece && spotOf(trees, piece)).toEqual({ story: 2, card: '2-1' });
  });

  it('is that card for changed code, whatever story the reviewer was in', () => {
    const { stories, trees } = reviewOf(
      packageOf({
        stories: [
          story(at('a'), sharedStep(symbolAt('src/a.ts', 'c'), 1)),
          story(at('b'), fullStep(at('c'), 1)),
        ],
      }),
    );
    const piece = stories[1]?.pieces[1];

    expect(
      piece && cardOf(trees, { symbol: piece.change.symbol, place: piece.place, piece }, 1),
    ).toEqual({ story: 2, card: '2-1' });
  });

  it('is for unchanged code its card in the same story, or else the first there is', () => {
    const between = symbolAt('src/between.ts', 'between');
    const before = symbolAt('src/between.ts', 'before');
    const through = (name: string) => ({ ...fullStep(at(name), 1), via: [before, between] });
    const { trees } = reviewOf(
      packageOf({ stories: [story(at('a'), through('c')), story(at('b'), through('d'))] }),
    );
    const code = { symbol: between, place: { filePath: 'src/between.ts', isOldCode: false } };
    const cards = trees.map(({ story: { number }, nodes }) => ({
      story: number,
      card: nodes.find(({ code: { symbol } }) => symbol.qualifiedName === 'between')?.id,
    }));

    expect(cards.map(({ card }) => typeof card)).toEqual(['string', 'string']);
    expect([undefined, 1, 2, 9].map((near) => cardOf(trees, code, near))).toEqual([
      cards[0],
      cards[0],
      cards[1],
      cards[0],
    ]);
  });

  it('is nowhere for code without a card', () => {
    const { trees } = reviewOf(packageOf({ stories: [story(at('a'))] }));
    const symbol = symbolAt('src/a.ts', 'other');

    expect(
      cardOf(trees, { symbol, place: { filePath: 'src/a.ts', isOldCode: false } }),
    ).toBeUndefined();
  });
});
