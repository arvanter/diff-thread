import { describe, expect, it } from 'vitest';
import { closedSize, closedTitle, openTitle } from '../../src/map/box-text.js';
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
