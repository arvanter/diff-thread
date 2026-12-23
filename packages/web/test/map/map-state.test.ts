import { FactKind } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { CardMode } from '../../src/map/card-text.js';
import {
  arrive,
  closeAll,
  firstMapState,
  goTo,
  openAll,
  showFact,
  spotOf,
  toggleFact,
  toggleOthers,
  toggleStory,
  type MapState,
} from '../../src/map/map-state.js';
import { reviewOf, type Review } from '../../src/model/review.js';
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

const OPEN = firstMapState(reviewWith(5));
const CLOSED = firstMapState(reviewWith(21));

const openIn = ({ openStories }: MapState): number[] =>
  [...openStories].sort((left, right) => left - right);

describe('the map at first', () => {
  it('has every story open up to 20 changed pieces, and none above', () => {
    expect(openIn(firstMapState(reviewWith(20)))).toEqual([1, 2]);
    expect(openIn(firstMapState(reviewWith(21)))).toEqual([]);
  });

  it('has compact cards, all of them lit, only the links of the reading order, and nowhere to go', () => {
    expect(OPEN).toEqual({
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

  it('keeps the shown fact when it goes to a card', () => {
    expect(goTo(showFact(OPEN, FactKind.gap), { story: 1 }).shownFact).toBe('gap');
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
});
