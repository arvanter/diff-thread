import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LineEnd } from '../../../src/map/pick/line-end.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { SHARED_PARTS } from '../../helpers/parts.js';

afterEach(cleanup);

function endsOf(way: LinkWay): HTMLElement[] {
  const { container } = render(
    <button type="button">
      tax
      <LineEnd way={way} />
    </button>,
  );

  return [...container.querySelectorAll<HTMLElement>(SHARED_PARTS.lineEnd)];
}

describe('the end of a line', () => {
  it.each([
    { what: 'a dot on what uses the pick', way: LinkWay.in, ends: ['dot'] },
    { what: 'an arrowhead on what the pick uses', way: LinkWay.out, ends: ['arrowhead'] },
    { what: 'one of each for both ways', way: LinkWay.both, ends: ['dot', 'arrowhead'] },
  ])('is $what', ({ way, ends }) => {
    expect(endsOf(way).map(({ dataset }) => dataset.lineEnd)).toEqual(ends);
  });

  it('isn’t read out, and has no words', () => {
    const ends = endsOf(LinkWay.both);

    expect(ends.map((end) => end.getAttribute('aria-hidden'))).toEqual(['true', 'true']);
    expect(screen.getByRole('button', { name: 'tax' }).textContent).toBe('tax');
  });
});
