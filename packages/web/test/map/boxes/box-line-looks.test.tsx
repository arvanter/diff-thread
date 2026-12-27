import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BoxLine,
  LineLayer,
  LineState,
  LineStrength,
  type LineLook,
} from '../../../src/map/boxes/box-line.js';
import styles from '../../../src/map/boxes/box-line.module.css';
import { LineWidth } from '../../../src/map/boxes/line-shape.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { SHARED_PARTS } from '../../helpers/parts.js';
import { rulesOf, styled } from '../../helpers/styled.js';

const RULES = rulesOf('map/boxes/box-line.module.css', styles);

const LOOKS: Readonly<Record<string, LineLook>> = {
  'coming in': { state: LineState.lit, way: LinkWay.in },
  'going out': { state: LineState.lit, way: LinkWay.out },
  'both ways': { state: LineState.lit, way: LinkWay.both },
  'coming in from further on': { state: LineState.further, way: LinkWay.in },
  'going further on': { state: LineState.further, way: LinkWay.out },
  'both ways further on': { state: LineState.further, way: LinkWay.both },
  dimmed: { state: LineState.dimmed },
  picked: { state: LineState.picked },
};

const ALL_LOOKS = [undefined, ...Object.values(LOOKS)];

const COLORS = ['stroke', 'fill'];
const STRENGTHS = ['opacity', 'stroke-opacity', 'fill-opacity'];

interface Drawn {
  look: LineLook | undefined;
  isOldUse?: boolean;
  isThrough?: boolean;
  strength?: LineStrength;
  width?: LineWidth;
  isMapTiny?: boolean;
}

afterEach(cleanup);

/** With a head at its end and a dot at its start. */
function draw({
  look,
  isOldUse = false,
  isThrough = false,
  strength = LineStrength.full,
  width = LineWidth.link,
  isMapTiny = false,
}: Drawn): Element {
  const { container } = render(
    <>
      <style>{RULES}</style>
      <svg data-is-tiny={isMapTiny}>
        <LineLayer strength={strength}>
          <BoxLine
            points={[
              { x: 0, y: 0 },
              { x: 60, y: 0 },
            ]}
            width={width}
            isStartUsed={false}
            isEndUsed
            isOldUse={isOldUse}
            isThrough={isThrough}
            {...(look === undefined ? {} : { look })}
          />
        </LineLayer>
      </svg>
    </>,
  );

  return container;
}

function pathsOf(drawn: Drawn): Element[] {
  return [...draw(drawn).querySelectorAll('path')];
}

describe('the look of a line beside a pick', () => {
  it.each([
    ['coming in', 'in', 'in'],
    ['going out', 'out', 'out'],
    ['both ways', 'both', 'both'],
    ['coming in from further on', 'in', 'in'],
    ['going further on', 'out', 'out'],
    ['both ways further on', 'both', 'both'],
    ['dimmed', 'wire', 'wire'],
    ['picked', 'path', 'path'],
    ['no look', 'wire', 'del'],
  ])('has one color for the line, its head and its dot: %s', (name, color, ofOldCode) => {
    const colorsOf = (isOldUse: boolean) =>
      pathsOf({ look: LOOKS[name], isOldUse }).map((part) => styled(part, COLORS));
    const all = (each: string) => [
      [`var(--${each})`, 'none'],
      ['', `var(--${each})`],
      ['', `var(--${each})`],
    ];

    expect(colorsOf(false)).toEqual(all(color));
    expect(colorsOf(true)).toEqual(all(ofOldCode));
  });

  it('never changes the dashes of the old code', () => {
    const dashes = ALL_LOOKS.map((look) =>
      pathsOf({ look, isOldUse: true, isThrough: true })
        .slice(0, 1)
        .map((line) => styled(line, ['stroke-dasharray', 'stroke-linecap'])),
    );

    expect(dashes).toEqual(ALL_LOOKS.map(() => [['var(--dash-old)', '']]));
  });

  it('never changes the dots of a line through unchanged code', () => {
    const dashes = ALL_LOOKS.map((look) =>
      pathsOf({ look, isThrough: true })
        .slice(0, 1)
        .map((line) => styled(line, ['stroke-dasharray', 'stroke-linecap'])),
    );

    expect(dashes).toEqual(ALL_LOOKS.map(() => [['var(--dash-through)', 'round']]));
  });
});

describe('the dashes of a line, by its width', () => {
  const dashesOf = (drawn: Omit<Drawn, 'look' | 'width'>): string[] =>
    Object.values(LineWidth).map((width) => {
      const [line] = pathsOf({ look: undefined, width, ...drawn });

      return line === undefined ? '' : getComputedStyle(line).strokeDasharray;
    });

  it('are larger gaps between the dots of every line on a small map', () => {
    expect(dashesOf({ isThrough: true, isMapTiny: true })).toEqual(
      Object.values(LineWidth).map(() => 'var(--dash-through-tiny)'),
    );
  });

  it('are those of its own width on a larger one', () => {
    expect(dashesOf({ isThrough: true })).toEqual([
      'var(--dash-through)',
      'var(--dash-through)',
      'var(--dash-through-strong)',
      'var(--dash-through-stripe)',
    ]);
  });

  it('stay those of the old code on a small map', () => {
    expect(dashesOf({ isOldUse: true, isThrough: true, isMapTiny: true })).toEqual(
      Object.values(LineWidth).map(() => 'var(--dash-old)'),
    );
  });
});

describe('the strength of a line beside a pick', () => {
  it.each([
    [LineStrength.faint, 'var(--strength-faint)'],
    [LineStrength.further, 'var(--strength-further)'],
    [LineStrength.full, ''],
  ])('belongs to its layer, here “%s”', (strength, opacity) => {
    const layers = draw({ look: undefined, strength }).querySelectorAll(SHARED_PARTS.layerOfLines);

    expect([...layers].map((layer) => styled(layer, STRENGTHS))).toEqual([[opacity, '', '']]);
  });

  it('is never one of the line itself', () => {
    const ofLines = ALL_LOOKS.flatMap((look) => [
      ...draw({ look }).querySelectorAll(`${SHARED_PARTS.lineOfBoxes}, path`),
    ]).map((part) => styled(part, STRENGTHS));

    // eslint-disable-next-line @typescript-eslint/no-unsafe-return -- It is only compared, and `toEqual` takes any type.
    expect(ofLines).toEqual(ALL_LOOKS.flatMap(() => Array(4).fill(['', '', ''])));
  });
});
