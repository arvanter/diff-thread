import { FactKind } from '@diffthread/core/types';
import { amount } from '../text/amounts.js';
import { nameInWords } from '../text/code-words.js';
import type { CodeRef } from '../model/code-refs.js';
import { FACT_WORDS } from '../text/words.js';
import { TEXT } from '../ui/values.js';
import { cutName, roomFor, type CutText } from './fit-text.js';

/** A name of a circle, or how much is left out. */
export type CircleLine = { name: CutText; isStart: boolean } | { words: string };

export const CIRCLE_LINE_HEIGHT = TEXT.caption.line;

/** Before each name that the one above it uses. */
export const CIRCLE_ARROW = '→ ';

const FONT_SIZE = TEXT.caption.size;
const MOST_NAMES = 6;
const MOST_CIRCLES = 2;

export function circleTitle(count: number): string {
  return count === 1
    ? FACT_WORDS[FactKind.circularDependency].title
    : amount(count, 'circular dependency', 'circular dependencies');
}

function linesOf(circle: readonly CodeRef[], room: number): CircleLine[] {
  const names = circle.map(({ symbol }, index) => {
    const whole = nameInWords(symbol);

    return { name: { shown: cutName(whole, room), whole }, isStart: index === 0 };
  });
  const left = names.length - MOST_NAMES;

  return left <= 0
    ? names
    : [
        ...names.slice(0, MOST_NAMES - 2),
        { words: `${CIRCLE_ARROW}${String(left + 1)} more` },
        ...names.slice(-1),
      ];
}

/** Each circle with one name per line, for a card with this much room beside its edges. */
export function circleLines(circles: readonly (readonly CodeRef[])[], width: number): CircleLine[] {
  const room = roomFor(width, FONT_SIZE) - CIRCLE_ARROW.length;
  const left = circles.length - MOST_CIRCLES;

  return [
    ...circles.slice(0, MOST_CIRCLES).flatMap((circle) => linesOf(circle, room)),
    ...(left <= 0 ? [] : [{ words: `and ${String(left)} more` }]),
  ];
}
