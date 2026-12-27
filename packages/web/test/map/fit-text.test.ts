import { describe, expect, it } from 'vitest';
import {
  cutEnd,
  cutMiddle,
  cutStart,
  nameLines,
  widthOf,
  widthOfWords,
} from '../../src/map/fit-text.js';

const ROOM = 20;

const NAMES = [
  { what: 'a short name', name: 'pay', lines: ['pay'] },
  { what: 'a name that just fits', name: 'RefundService.create', lines: ['RefundService.create'] },
  {
    what: 'a name that doesn’t',
    name: 'OrdersController.refund',
    lines: ['OrdersController.', 'refund'],
  },
  {
    what: 'a last part that fits no line',
    name: 'Story3Service.loadEverythingThatStep1Needs',
    lines: ['Story3Service.', 'loadEverythingThat', 'Step1Needs'],
  },
  {
    what: 'a first part that fits no line',
    name: 'RefundNotificationControllerFactory.create',
    lines: ['RefundNotification', 'ControllerFactory.', 'create'],
  },
  {
    what: 'capitals only',
    name: 'MAX_NUMBER_OF_RETRIES_FOR_REFUNDS',
    lines: ['MAX_NUMBER_OF_', 'RETRIES_FOR_REFUNDS'],
  },
  {
    what: 'nothing to break at',
    name: 'abcdefghijklmnopqrstuvwxyz',
    lines: ['abcdefghijklmnopqrst', 'uvwxyz'],
  },
  {
    what: 'characters twice as wide',
    name: '日本語の名前を持つ関数です',
    lines: ['日本語の名前を持つ関', '数です'],
  },
];

describe('the lines of a name', () => {
  it.each(NAMES)('are $lines.length for $what', ({ name, lines }) => {
    expect(nameLines(name, ROOM, 4)).toEqual(lines);
  });

  it('are cut after the last one there is room for, also for a name of a million characters', () => {
    const full = 'a'.repeat(ROOM);

    expect(nameLines('a'.repeat(1_000_000), ROOM, 4)).toEqual([
      full,
      full,
      full,
      `${'a'.repeat(ROOM - 1)}…`,
    ]);
    expect(nameLines('OrdersController.refundEverythingAtOnce', ROOM, 2)).toEqual([
      'OrdersController.',
      'refundEverythingAtO…',
    ]);
  });
});

describe('a name with a million places to break it', () => {
  it('is broken as quickly as a short one', { retry: 2 }, () => {
    const start = performance.now();

    expect(nameLines('ab.'.repeat(300_000), 6, 2)).toEqual(['ab.ab.', 'ab.ab…']);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('a text of one line', () => {
  it('stays whole when it fits', () => {
    expect(cutStart('src/refund.ts:12', ROOM)).toBe('src/refund.ts:12');
    expect(cutEnd('this.handlers[k](...)', 21)).toBe('this.handlers[k](...)');
  });

  it('loses its start or its end when it doesn’t', () => {
    expect(cutStart('src/area-1/story-1.service.ts:45', ROOM)).toBe('…ory-1.service.ts:45');
    expect(cutEnd('this.handlers[key](...)', ROOM)).toBe('this.handlers[key](…');
  });

  it('counts a wide character as two, and never splits one', () => {
    expect(cutEnd('名前名前名前', 8)).toBe('名前名…');
    expect(cutStart('😀😀😀😀', 6)).toBe('…😀😀');
  });
});

describe('a text that loses its middle', () => {
  it('keeps its start and its end, and one letter more of the end where the room is even', () => {
    expect(cutMiddle('administrationDashboard.ts', 11)).toBe('admin…rd.ts');
    expect(cutMiddle('administrationDashboard.ts', 12)).toBe('admin…ard.ts');
  });

  it('stays whole when it fits', () => {
    expect(cutMiddle('src/refund.ts:12', 16)).toBe('src/refund.ts:12');
  });

  it('counts a wide character as two, and never splits one', () => {
    expect(cutMiddle('😀😀😀😀😀', 8)).toBe('😀…😀😀');
  });
});

describe('the width of a text', () => {
  it('goes by the widest letter of a font for code, and for words by a smaller one', () => {
    expect(widthOf('999 cards', 12)).toBeCloseTo(68.04);
    expect(widthOfWords('999 cards', 12)).toBeCloseTo(58.86);
  });

  it('counts a wide character as two letters, and the signs that the page puts in as one', () => {
    expect(widthOf('名前', 10)).toBeCloseTo(25.2);
    expect(widthOf('+191 −0', 12)).toBeCloseTo(52.92);
    expect(widthOf('a…b', 10)).toBeCloseTo(18.9);
  });
});
