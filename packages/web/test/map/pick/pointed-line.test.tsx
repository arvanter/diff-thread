import { cleanup, render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { LineState } from '../../../src/map/boxes/box-line.js';
import lineStyles from '../../../src/map/boxes/box-line.module.css';
import { LineWidth, shapeOf } from '../../../src/map/boxes/line-shape.js';
import { FrameAtLineEnd, PointedLine } from '../../../src/map/pick/pointed-line.js';
import styles from '../../../src/map/pick/pointed-line.module.css';
import { LinkWay } from '../../../src/model/link-way.js';
import { SHARED_PARTS } from '../../helpers/parts.js';
import { rulesOf, styled } from '../../helpers/styled.js';

const RULES = [
  rulesOf('map/boxes/box-line.module.css', lineStyles),
  rulesOf('map/pick/pointed-line.module.css', styles),
].join('\n');

type Line = ComponentProps<typeof PointedLine>;

/** For each width, in their order. */
const ONE_STEP_WIDER = [LineWidth.lit, LineWidth.strong, LineWidth.stripe, LineWidth.stripe];

const LINE: Line = {
  points: [
    { x: 0, y: 0 },
    { x: 60, y: 0 },
  ],
  width: LineWidth.link,
  isStartUsed: false,
  isEndUsed: true,
  isOldUse: false,
  isThrough: false,
  hasFocus: false,
};

afterEach(cleanup);

function draw(line: Partial<Line>, isMapTiny = false): Element[][] {
  const { container } = render(
    <>
      <style>{RULES}</style>
      <svg data-is-tiny={isMapTiny}>
        <PointedLine {...LINE} {...line} />
      </svg>
    </>,
  );
  const ofLine = [...container.querySelectorAll(`${SHARED_PARTS.lineOfBoxes} > path`)];
  const behind = [...container.querySelectorAll('path')].filter((path) => !ofLine.includes(path));

  return [ofLine, behind];
}

const lit = (way: LinkWay): Partial<Line> => ({ look: { state: LineState.lit, way } });
const further = (way: LinkWay): Partial<Line> => ({ look: { state: LineState.further, way } });

describe('the color of a line that stands out', () => {
  it.each([
    ['ink', 'with nothing picked', {}],
    ['del', 'only in the old code, with nothing picked', { isOldUse: true }],
    ['ink', 'dimmed', { look: { state: LineState.dimmed } }],
    ['ink', 'dimmed, in the old code', { look: { state: LineState.dimmed }, isOldUse: true }],
    ['path', 'picked', { look: { state: LineState.picked } }],
    ['path', 'picked, in the old code', { look: { state: LineState.picked }, isOldUse: true }],
    ['in', 'coming in', lit(LinkWay.in)],
    ['out', 'going out', lit(LinkWay.out)],
    ['both', 'both ways', lit(LinkWay.both)],
    ['in', 'coming in from further on', further(LinkWay.in)],
    ['out', 'going further on, in the old code', { ...further(LinkWay.out), isOldUse: true }],
  ] as const)('is %s for one %s, on its head and its dot too', (color, _, line) => {
    for (const hasFocus of [false, true]) {
      const [ofLine = []] = draw({ ...line, hasFocus });

      expect(ofLine.map((part) => styled(part, ['stroke', 'fill']))).toEqual([
        [`var(--${color})`, 'none'],
        ['', `var(--${color})`],
        ['', `var(--${color})`],
      ]);
      cleanup();
    }
  });
});

describe('the width of a line that stands out', () => {
  const widthOf = (line: Partial<Line>): string => {
    const [path] = draw(line)[0] ?? [];
    const width = path === undefined ? '' : getComputedStyle(path).strokeWidth;

    cleanup();

    return width;
  };

  it('is one step more than its links have, and never more than the widest', () => {
    const looks = [{}, { look: { state: LineState.dimmed } }, lit(LinkWay.in), further(LinkWay.in)];

    for (const look of looks) {
      expect(Object.values(LineWidth).map((width) => widthOf({ ...look, width }))).toEqual(
        ONE_STEP_WIDER.map((width) => `var(--stroke-${width})`),
      );
    }
  });

  it('leaves its dashes and its dots', () => {
    const dashesOf = (line: Partial<Line>): string[] =>
      (draw(line)[0] ?? []).slice(0, 1).map((path) => getComputedStyle(path).strokeDasharray);

    expect(dashesOf({ isOldUse: true })).toEqual(['var(--dash-old)']);
    expect(dashesOf({ isThrough: true })).toEqual(['var(--dash-through)']);
  });
});

describe('what tells a line that stands out', () => {
  const PATH = shapeOf({ ...LINE, width: LineWidth.lit }).line;
  const LOOK = ['stroke', 'stroke-width', 'stroke-opacity'];

  const behind = (line: Partial<Line>, isMapTiny?: boolean): string[][] => {
    const [, paths = []] = draw(line, isMapTiny);

    expect(paths.map((path) => path.getAttribute('d'))).toEqual(paths.map(() => PATH));

    return paths.map((path) => styled(path, LOOK));
  };

  it('is a band behind it under the mouse, as wide as the area to press', () => {
    expect(behind({})).toEqual([['var(--path)', '14', 'var(--strength-faint)']]);
    cleanup();
    expect(behind({}, true)).toEqual([['var(--path)', '22', 'var(--strength-faint)']]);
  });

  it('has the ground between the band and the line below, whose dots stand elsewhere', () => {
    expect(behind({ isThrough: true })).toEqual([
      ['var(--bg)', 'calc(var(--line-width) + 2 * var(--space-hair))', ''],
      ['var(--path)', '14', 'var(--strength-faint)'],
    ]);
  });

  it('is a line along both its sides with the focus, with a gap, and no band', () => {
    expect(behind({ hasFocus: true })).toEqual([
      [
        'var(--path)',
        'calc(var(--line-width) + 2 * var(--space-hair) + 2 * var(--stroke-strong))',
        '',
      ],
      ['var(--bg)', 'calc(var(--line-width) + 2 * var(--space-hair))', ''],
    ]);
  });

  it.each(Object.values(LineWidth).map((width, index) => ({ width, index })))(
    'counts the focus from the width that is drawn: $width',
    ({ width, index }) => {
      const { container } = render(
        <svg>
          <PointedLine {...LINE} width={width} hasFocus />
        </svg>,
      );
      const line = container.querySelector<SVGElement>(SHARED_PARTS.lineThatStandsOut);

      expect(line?.style.getPropertyValue('--line-width')).toBe(
        `var(--stroke-${ONE_STEP_WIDER[index] ?? ''})`,
      );
    },
  );
});

describe('the frame of a box at the end of such a line', () => {
  it('lies right on the frame of the box, lets the mouse through, and isn’t read out', () => {
    const { container } = render(
      <>
        <style>{RULES}</style>
        <FrameAtLineEnd x={12} y={24} width={144} height={96} />
      </>,
    );
    const frame = container.querySelector<HTMLElement>(SHARED_PARTS.frameOfLine);
    const { left, top, width, height } = frame?.style ?? {};

    expect([left, top, width, height]).toEqual(['12px', '24px', '144px', '96px']);
    expect(frame && styled(frame, ['pointer-events', 'position'])).toEqual(['none', 'absolute']);
    expect(frame?.getAttribute('aria-hidden')).toBe('true');
  });
});
