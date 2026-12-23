import { describe, expect, it } from 'vitest';
import { closedSize, closedTitle, openTitle, pathButtonPlace } from '../../src/map/box-text.js';
import { storiesOf, type ReviewStory } from '../../src/model/stories.js';
import { modified, story, symbolAt } from '../helpers/review-package.js';

function storyNamed(name: string): ReviewStory {
  const [first] = storiesOf([story(modified(symbolAt('src/order-card.ts', name)))]);

  if (first === undefined) {
    throw new Error('There is no story.');
  }

  return first;
}

const LONG = 'RefundNotificationController.loadEverythingThatStepOneNeeds';

describe('the title of a story’s box', () => {
  it('takes up to two lines when the box is closed', () => {
    expect(closedTitle(storyNamed('OrdersController.refund')).lines).toEqual([
      'OrdersController.refund',
    ]);
    expect(closedTitle(storyNamed(LONG))).toEqual({
      lines: ['RefundNotificationController.', 'loadEverythingThatStepOneNee…'],
      whole: LONG,
    });
  });

  it('takes one line when the box is open, with more of the name in a wider box', () => {
    expect(openTitle(storyNamed(LONG), 340)).toEqual({
      lines: ['RefundNotificationController…'],
      whole: LONG,
    });
    expect(openTitle(storyNamed(LONG), 640).lines).toEqual([LONG]);
  });

  it('keeps the words for a part apart, and makes room for them', () => {
    const template = storyNamed('OrderCardWithAVeryLongName.<template>');

    expect(closedTitle(template)).toMatchObject({
      part: 'template of',
      lines: ['OrderCardWithAVeryLongName'],
    });
    expect(openTitle(template, 340)).toMatchObject({
      part: 'template of',
      lines: ['OrderCardWithAVe…'],
    });
  });
});

describe('the size of a closed box', () => {
  it('grows with the lines of the title and with each kind of warning', () => {
    const short = storyNamed('pay');

    expect([0, 1, 3].map((warnings) => closedSize(short, warnings))).toEqual([
      { width: 340, height: 64 },
      { width: 340, height: 88 },
      { width: 340, height: 136 },
    ]);
    expect(closedSize(storyNamed(LONG), 0).height).toBe(84);
    expect(closedSize(storyNamed('OrderCard.<template>'), 0).height).toBe(84);
  });
});

describe('the place of the button for the path of a story', () => {
  const [short, long] = [storyNamed('pay'), storyNamed(LONG)];
  const leftIn = (story: ReviewStory, width: number): number =>
    pathButtonPlace(story, { width, isOpen: true }).left;

  it('is right after the title of an open story, however wide its box is', () => {
    expect(leftIn(short, 5000)).toBe(leftIn(short, 340));
    expect(leftIn(short, 340)).toBeLessThan(120);
    expect(leftIn(long, 5000)).toBeGreaterThan(leftIn(short, 5000) + (LONG.length - 3) * 8.4);
    expect(leftIn(long, 5000)).toBeLessThan(700);
  });

  it('counts the words for a part, which stand before the name', () => {
    const template = storyNamed('OrderCard.<template>');

    expect(leftIn(template, 5000)).toBeGreaterThan(
      leftIn(storyNamed('OrderCard'), 5000) + 'template of '.length * 8,
    );
  });

  it('is at the right edge where the title leaves no more room, and in a closed story', () => {
    expect(leftIn(long, 340)).toBe(284);
    expect(pathButtonPlace(short, { width: 340, isOpen: false }).left).toBe(284);
  });

  it('is beside the title when the story is open, and below it when it is closed', () => {
    const topOf = (story: ReviewStory, isOpen: boolean): number =>
      pathButtonPlace(story, { width: 340, isOpen }).top;

    expect([topOf(short, true), topOf(short, false), topOf(long, false)]).toEqual([10, 30, 50]);
  });
});
