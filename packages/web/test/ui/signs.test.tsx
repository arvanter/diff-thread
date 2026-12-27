import { cleanup, render } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Dot } from '../../src/ui/dot.js';
import { LineCounts } from '../../src/ui/line-counts.js';
import { ReviewedSign } from '../../src/ui/reviewed-sign.js';

afterEach(cleanup);

const drawn = (signs: JSX.Element): HTMLElement[] =>
  [...render(signs).container.children].filter((sign) => sign instanceof HTMLElement);

const lines = (added: number, removed = 0): { added: number; removed: number } => ({
  added,
  removed,
});

describe('the signs beside words', () => {
  it('are not read out: what holds them says it in words', () => {
    const signs = drawn(
      <>
        <Dot lines={lines(3)} />
        <ReviewedSign />
        <LineCounts lines={lines(3, 1)} />
      </>,
    );

    expect(signs.map((sign) => sign.getAttribute('aria-hidden'))).toEqual(['true', 'true', 'true']);
  });
});

describe('a dot', () => {
  it('says whether it is a warning', () => {
    const dots = drawn(
      <>
        <Dot lines={lines(3)} />
        <Dot lines={lines(3)} isWarned />
      </>,
    );

    expect(dots.map(({ dataset }) => dataset.isWarned)).toEqual(['false', 'true']);
  });

  it('grows with the changed lines, up to its limit', () => {
    const dots = drawn(
      <>
        <Dot lines={lines(0)} />
        <Dot lines={lines(9, 7)} />
        <Dot lines={lines(5000, 5000)} />
        <Dot lines={lines(9, 7)} isSmall />
        <Dot lines={lines(5000, 5000)} isSmall />
      </>,
    );

    expect(dots.map(({ style: { width, height } }) => [width, height])).toEqual([
      ['12px', '12px'],
      ['28px', '28px'],
      ['48px', '48px'],
      ['20px', '20px'],
      ['28px', '28px'],
    ]);
  });
});

describe('a tick', () => {
  it('says when it is on a corner', () => {
    const ticks = drawn(
      <>
        <ReviewedSign />
        <ReviewedSign isOnCorner />
      </>,
    );

    expect(ticks.map(({ dataset }) => dataset.isOnCorner)).toEqual([undefined, 'true']);
  });
});

describe('the counts of lines', () => {
  it('have a real minus sign', () => {
    expect(drawn(<LineCounts lines={lines(3, 1)} />).map((counts) => counts.textContent)).toEqual([
      '+3 \u22121',
    ]);
  });
});
