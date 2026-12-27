import { cleanup, render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { BoxLine } from '../../../src/map/boxes/box-line.js';
import { LineWidth, shapeOf } from '../../../src/map/boxes/line-shape.js';
import { SHARED_PARTS } from '../../helpers/parts.js';

type Line = ComponentProps<typeof BoxLine>;

const LINE: Line = {
  points: [
    { x: 0, y: 0 },
    { x: 60, y: 0 },
    { x: 60, y: 100 },
  ],
  width: LineWidth.link,
  isStartUsed: false,
  isEndUsed: true,
  isOldUse: false,
  isThrough: false,
};

afterEach(cleanup);

function show(...lines: readonly Partial<Line>[]): Element[] {
  const { container } = render(
    <svg>
      {lines.map((line, index) => (
        <BoxLine key={index} {...LINE} {...line} />
      ))}
    </svg>,
  );

  return [...container.querySelectorAll(SHARED_PARTS.lineOfBoxes)];
}

function kindOf(line: Element | undefined): (string | null | undefined)[] {
  return ['data-old-use', 'data-is-through'].map((name) => line?.getAttribute(name));
}

function drawn(line: Element | undefined): (string | null)[] {
  return [...(line?.querySelectorAll('path') ?? [])].map((path) => path.getAttribute('d'));
}

describe('a line between two boxes', () => {
  it.each([
    ['only in the old code', { isOldUse: true }, ['true', 'false']],
    ['through unchanged code', { isThrough: true }, ['false', 'true']],
    ['both of these', { isOldUse: true, isThrough: true }, ['true', 'true']],
    ['none of these', {}, ['false', 'false']],
  ])('says that it is %s', (_, line, kind) => {
    expect(show(line).map(kindOf)).toEqual([kind]);
  });

  it.each(Object.values(LineWidth))('says that it is as wide as “%s”', (width) => {
    expect(show({ width }).map((line) => line.getAttribute('data-width'))).toEqual([width]);
  });

  it('never has the attribute that means “on a path” to the test of high contrast colors', () => {
    expect(show(LINE).map((line) => line.hasAttribute('data-kind'))).toEqual([false]);
  });

  it('is one group with its line, its head and its dot, each line with its own', () => {
    const { line, heads, dots } = shapeOf(LINE);

    expect(show(LINE, { isEndUsed: false }).map(drawn)).toEqual([
      [line, heads, dots],
      [shapeOf({ ...LINE, isEndUsed: false }).line, shapeOf({ ...LINE, isEndUsed: false }).dots],
    ]);
  });

  it('has no empty path where it has no dot', () => {
    const both = { isStartUsed: true };
    const { line, heads } = shapeOf({ ...LINE, ...both });

    expect(show(both).map(drawn)).toEqual([[line, heads]]);
  });
});
