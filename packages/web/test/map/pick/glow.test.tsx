import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { FrameKind } from '../../../src/map/pick/frame.js';
import { Glow } from '../../../src/map/pick/glow.js';
import {
  HIGH_CONTRAST,
  pageStyles,
  valuesOfTheList,
  type StyleDeclaration,
} from '../../helpers/page-styles.js';
import { SHARED_PARTS } from '../../helpers/parts.js';

const MODULE = 'map/pick/glow.module.css';
const PLACE = { x: 24, y: 56, width: 200, height: 40 };

let styles: StyleDeclaration[];

beforeAll(async () => {
  styles = await pageStyles();
}, 120_000);

afterEach(cleanup);

/** Of the glow itself with '', and else of the part or the kind that is behind its name. */
function lookOf(what: string): Record<string, string> {
  return Object.fromEntries(
    styles
      .filter(({ file }) => file === MODULE)
      .filter(({ selector }) =>
        selector.split(', ').some((each) => each.replace(/^\.\w+/, '') === what),
      )
      .map(({ property, value }) => [property, value]),
  );
}

function showGlow(kind: FrameKind): HTMLElement {
  const { container } = render(<Glow frame={{ place: PLACE, kind }} />);
  const [glow, ...others] = container.querySelectorAll<HTMLElement>(SHARED_PARTS.glow);

  expect(others).toEqual([]);

  if (glow === undefined) {
    throw new Error('There is no glow.');
  }

  return glow;
}

describe('the glow of a pick', () => {
  it.each(Object.values(FrameKind))('stands where it is told, around a %s', (around) => {
    const { dataset, style } = showGlow(around);

    expect(dataset.around).toBe(around);
    expect([style.left, style.top, style.width, style.height]).toEqual([
      '24px',
      '56px',
      '200px',
      '40px',
    ]);
  });

  it.each([
    { part: 'fade', shape: '::before', name: 'far', strength: '--strength-glow' },
    { part: 'band', shape: '::after', name: 'near', strength: '--strength-glow-near' },
  ])('has a $part in the color of a pick, larger than its frame', ({ shape, name, strength }) => {
    expect(lookOf(shape)).toEqual({
      position: 'absolute',
      background: 'var(--path)',
      content: "''",
      inset: `calc(-1 * var(--glow-${name}-out))`,
      opacity: `var(${strength})`,
      filter: `blur(var(--glow-${name}-blur))`,
    });
  });

  it.each([
    [FrameKind.box, '--corner-box'],
    [FrameKind.card, '--corner-control'],
    [FrameKind.square, '--corner-mark'],
  ])('has the corners of a %s, as much larger as each part reaches out', (kind, corner) => {
    const ofKind = `[data-around='${kind}']`;

    expect([lookOf(`${ofKind}::before`), lookOf(`${ofKind}::after`)]).toEqual([
      { 'border-radius': `calc(var(${corner}) + var(--glow-far-out))` },
      { 'border-radius': `calc(var(${corner}) + var(--glow-near-out))` },
    ]);
  });

  it('isn’t there in high contrast colors', () => {
    expect(valuesOfTheList(styles, HIGH_CONTRAST)).toMatchObject({
      'strength-glow': '0',
      'strength-glow-near': '0',
    });
  });

  it('isn’t read out', () => {
    const glow = showGlow(FrameKind.box);

    expect(glow.getAttribute('aria-hidden')).toBe('true');
    expect(glow.textContent).toBe('');
  });

  it('lets a press through to what is below it', () => {
    const presses = styles.filter(
      ({ file, selector, property }) =>
        file === MODULE && /^\.\w+$/.test(selector) && property === 'pointer-events',
    );

    expect(presses.map(({ value, media }) => [value, media])).toEqual([['none', []]]);
  });
});
