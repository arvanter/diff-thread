import { cleanup, render, type RenderResult } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LineWidth } from '../../../src/map/boxes/line-shape.js';
import { FrameKind, type Frame } from '../../../src/map/pick/frame.js';
import { lightOf, type LineOfLight, type Picked } from '../../../src/map/pick/light-times.js';
import { LineColor } from '../../../src/map/pick/light-values.js';
import { LightOnFrames, LightOnGlow, LightOnLines } from '../../../src/map/pick/moving-light.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { standInForAnimations, type AskedAnimation } from '../../helpers/animations.js';
import { pageStyles } from '../../helpers/page-styles.js';
import { SHARED_PARTS } from '../../helpers/parts.js';

const LIGHT = SHARED_PARTS.light;
const START = 1234;
const DASHES = [90, 78, 66, 54, 42, 30, 18, 8];

const PICK: Frame = { place: { x: 100, y: 0, width: 190, height: 40 }, kind: FrameKind.card };
const RIGHT: Frame = { place: { x: 670, y: 0, width: 190, height: 60 }, kind: FrameKind.box };
const LEFT: Frame = { place: { x: -280, y: 0, width: 190, height: 40 }, kind: FrameKind.card };
const IN_ITS_BOX: Frame = { place: { x: 12, y: 46, width: 190, height: 40 }, kind: FrameKind.card };

const OUT: LineOfLight = {
  points: [
    { x: 290, y: 20 },
    { x: 670, y: 20 },
  ],
  path: 'M290 20L663 20',
  width: LineWidth.strong,
  color: LinkWay.out,
  way: LinkWay.out,
  isPickAtEnd: false,
  ends: { atPick: PICK, far: RIGHT },
};
const IN: LineOfLight = {
  points: [
    { x: -90, y: 20 },
    { x: 100, y: 20 },
  ],
  path: 'M-90 20L93 20',
  width: LineWidth.lit,
  color: LinkWay.in,
  way: LinkWay.in,
  isPickAtEnd: true,
  ends: { atPick: PICK, far: LEFT },
};
const BOTH: LineOfLight = { ...OUT, color: LinkWay.both, way: LinkWay.both };

function thing(...lines: readonly LineOfLight[]): Picked {
  return { thing: { frame: PICK, isInBox: false }, lines };
}

const LightOf = ({ picked, zoom }: { picked: Picked; zoom: number }): JSX.Element => {
  const moving = { light: lightOf(picked, zoom), start: START };

  return (
    <>
      <LightOnGlow {...moving} frame={IN_ITS_BOX} />
      <svg>
        <LightOnLines {...moving} />
      </svg>
      <LightOnFrames {...moving} />
    </>
  );
};

let asked: AskedAnimation[];

beforeEach(() => {
  asked = standInForAnimations();
});

afterEach(cleanup);

function show(picked: Picked, zoom = 1): RenderResult {
  return render(<LightOf picked={picked} zoom={zoom} />);
}

function layer(name: string): Element[] {
  return [...document.querySelectorAll(`${LIGHT}[data-light="${name}"]`)];
}

function shapes(): Element[] {
  return [
    ...layer('glow'),
    ...layer('lines').flatMap((each) => [...each.querySelectorAll('path')]),
    ...layer('frames').flatMap((each) => [...each.children]),
  ];
}

function placeOf(element: Element | undefined): string[] {
  const { left, top, width, height } = (element as HTMLElement).style;

  return [left, top, width, height];
}

function own(element: Element | null | undefined, name: string): string {
  return (element as HTMLElement).style.getPropertyValue(name);
}

function running(): AskedAnimation[] {
  return asked.filter(({ wasStopped }) => !wasStopped);
}

function animationOf(element: Element | undefined): AskedAnimation | undefined {
  return running().find((each) => each.element === element);
}

describe('the light on a pick', () => {
  it.each([
    ['without a line', [], { glow: 1, paths: 0, frames: 1 }],
    ['with a line out', [OUT], { glow: 1, paths: 8, frames: 2 }],
    ['with a line in', [IN], { glow: 1, paths: 8, frames: 3 }],
    ['with a line both ways', [BOTH], { glow: 1, paths: 16, frames: 4 }],
    ['with all three', [OUT, IN, BOTH], { glow: 1, paths: 32, frames: 7 }],
  ])('has a shape for each part %s', (_, lines, howMany) => {
    show(thing(...lines));

    const paths = layer('lines').flatMap((each) => [...each.querySelectorAll('path')]);
    const frames = layer('frames').flatMap((each) => [...each.children]);

    expect({ glow: layer('glow').length, paths: paths.length, frames: frames.length }).toEqual(
      howMany,
    );
  });

  it('gives each shape one animation, all with one start and the length of a round, without an end', () => {
    show(thing(OUT, IN));

    expect(asked).toHaveLength(21);
    expect(shapes()).toHaveLength(21);
    expect(new Set(asked.map(({ element }) => element))).toEqual(new Set(shapes()));
    expect(asked.map(({ startTime }) => startTime)).toEqual(asked.map(() => START));
    expect(asked.map(({ options: { duration, iterations } }) => [duration, iterations])).toEqual(
      asked.map(() => [4600, Infinity]),
    );
  });

  it('lets each part begin when its time has come, and shows nothing of it before', () => {
    show(thing(OUT));

    const [band, spot] = layer('frames').flatMap((each) => [...each.children]);
    const [dash] = layer('lines').flatMap((each) => [...each.querySelectorAll('path')]);
    const delays = [layer('glow')[0], band, dash, spot].map((each) => {
      const { delay, fill } = animationOf(each)?.options ?? {};

      return [Math.round(Number(delay)), fill];
    });

    expect(delays).toEqual([
      [0, 'backwards'],
      [0, 'backwards'],
      [500 + 1000 - 237, 'backwards'],
      [500 + 3000 - 400, 'backwards'],
    ]);
  });

  it('moves a band over the frame and over the glow, from before the pick to behind it', () => {
    show(thing());

    const [glow] = layer('glow');
    const [band] = layer('frames').flatMap((each) => [...each.children]);

    expect(placeOf(band)).toEqual(['100px', '0px', '190px', '40px']);
    expect(placeOf(glow)).toEqual(['-18px', '16px', '250px', '100px']);
    expect(animationOf(band)?.steps.map(({ maskPosition }) => maskPosition)).toEqual([
      '-190px 0px',
      '190px 0px',
      '190px 0px',
    ]);
    expect(animationOf(glow)?.steps.map(({ maskPosition }) => maskPosition)).toEqual([
      '-160px 0px',
      '220px 0px',
      '220px 0px',
    ]);
    expect(animationOf(band)?.steps.map(({ offset }) => offset)).toEqual([0, 2000 / 2600, 1]);
  });

  it('draws the path of the line, told its counted length, in its width and a color made of its own', () => {
    show(thing(OUT));

    const paths = layer('lines').flatMap((each) => [...each.querySelectorAll('path')]);

    expect(paths.map((path) => path.getAttribute('d'))).toEqual(DASHES.map(() => OUT.path));
    expect(paths.map((path) => path.getAttribute('pathLength'))).toEqual(DASHES.map(() => '380'));
    expect(paths.map((path) => own(path, '--light-dash'))).toEqual(
      DASHES.map((dash) => `${String(dash)} 470`),
    );
    expect(own(paths[0]?.parentElement, '--light-width')).toBe('var(--stroke-strong)');
    expect(own(paths[0]?.parentElement, '--light-color')).toContain('var(--out)');
  });

  it('has the middle of all dashes at one place, from half a light before the line to half behind it', () => {
    show(thing(OUT));

    const middles = layer('lines')
      .flatMap((each) => [...each.querySelectorAll('path')])
      .map((path, index) =>
        animationOf(path)?.steps.map(
          ({ strokeDashoffset }) =>
            (DASHES[index] ?? 0) / 2 - Number.parseFloat(String(strokeDashoffset)),
        ),
      );

    expect(middles).toEqual(DASHES.map(() => [-45, 425, 425]));
  });

  it('goes against the path where the use does, and never turns the path round', () => {
    show(thing({ ...IN, isPickAtEnd: false }));

    const paths = layer('lines').flatMap((each) => [...each.querySelectorAll('path')]);
    const [first] = paths;

    expect(first?.getAttribute('d')).toBe(IN.path);
    expect(animationOf(first)?.steps.map(({ strokeDashoffset }) => strokeDashoffset)).toEqual([
      `${String(45 - 235)}px`,
      `${String(45 + 45)}px`,
      `${String(45 + 45)}px`,
    ]);
  });

  it('lights a frame around the place where the line ends, most after a third of the time', () => {
    show(thing(OUT));

    const [, spot] = layer('frames').flatMap((each) => [...each.children]);

    expect(placeOf(spot)).toEqual(['670px', '0px', '190px', '60px']);
    expect(own(spot, '--light-mask')).toContain('95px at 0px 20px');
    expect(animationOf(spot)?.steps).toEqual([
      { opacity: 0, offset: 0 },
      { opacity: 0.95, offset: 500 / 4600 },
      { opacity: 0, offset: 1500 / 4600 },
      { opacity: 0, offset: 1 },
    ]);
  });

  it('knows whether it lies on a box or on a card', () => {
    show(thing(OUT, IN));

    const kinds = [...layer('glow'), ...layer('frames').flatMap((each) => [...each.children])].map(
      (each) => each.getAttribute('data-on'),
    );

    expect(kinds).toEqual(['card', 'card', 'box', 'card', 'card']);
  });

  it('isn’t read out', () => {
    show(thing(OUT, IN));

    const layers = [...document.querySelectorAll(LIGHT)];

    expect(layers.map((each) => each.getAttribute('aria-hidden'))).toEqual([
      'true',
      'true',
      'true',
    ]);
  });
});

describe('the look of the light', () => {
  it('has the colors, sizes and the shape of the design system', () => {
    show(thing(OUT));

    const [glow] = layer('glow');
    const [band, spot] = layer('frames').flatMap((each) => [...each.children]);
    const line = document.querySelector('path')?.parentElement;

    expect(own(glow, '--light-color')).toBe(
      'light-dark(color-mix(in srgb, #4f7dff 75%, transparent), color-mix(in srgb, #d3deff 50%, transparent))',
    );
    expect(['--light-room', '--light-out', '--light-blur'].map((name) => own(glow, name))).toEqual([
      '30px',
      '3px',
      '5px',
    ]);
    expect(own(line, '--light-color')).toBe(
      'color-mix(in srgb, color-mix(in srgb, var(--out) 25%, #ffffff) 20%, transparent)',
    );
    expect(own(band, '--light-color')).toBe('light-dark(#cddaff, #ffffff)');
    expect(own(spot, '--light-color')).toBe('#ffffff');
    expect(own(band, '--light-mask')).toMatch(/^linear-gradient\(to right, .* \/ 190px 100%$/);
    expect(own(band, '--light-mask').match(/[\d.]+(?=\))/g)).toEqual([
      '0',
      '0.04',
      '0.16',
      '0.42',
      '0.78',
      '1',
      '0.78',
      '0.42',
      '0.16',
      '0.04',
      '0',
    ]);
  });

  it('lets a press through to what is below it', async () => {
    const presses = (await pageStyles()).filter(
      ({ file, property }) =>
        file === 'map/pick/moving-light.module.css' && property === 'pointer-events',
    );

    expect(presses.map(({ value, media }) => [value, media])).toEqual([
      ['none', []],
      ['none', []],
      ['none', []],
    ]);
  }, 120_000);
});

describe('the light on a line that was picked', () => {
  it('has no band, and lights both its ends', () => {
    show({ lines: [{ ...OUT, color: LineColor.path, ends: { atPick: LEFT, far: RIGHT } }] });

    const spots = layer('frames').flatMap((each) => [...each.children]);

    expect(layer('glow')).toEqual([]);
    expect(spots.map(placeOf)).toEqual([
      ['-280px', '0px', '190px', '40px'],
      ['670px', '0px', '190px', '60px'],
    ]);
    expect(own(document.querySelector('path')?.parentElement, '--light-color')).toContain(
      'var(--path)',
    );
  });
});

describe('a light that is no longer needed', () => {
  function runsOnEachShape(): void {
    expect(shapes()).not.toEqual([]);
    expect(running()).toHaveLength(shapes().length);
    expect(new Set(running().map(({ element }) => element))).toEqual(new Set(shapes()));
  }

  it.each([
    ['another pick', thing(IN), 1],
    ['a pick with more lines', thing(OUT, IN, BOTH), 1],
    ['another zoom', thing(OUT), 2],
  ])('stops, and with %s each shape has one that runs', (_, picked, zoom) => {
    const { rerender } = show(thing(OUT));
    const before = [...asked];

    rerender(<LightOf picked={picked} zoom={zoom} />);

    expect(before.map(({ wasStopped }) => wasStopped)).toEqual(before.map(() => true));
    runsOnEachShape();
  });

  it('stops when it is taken away', () => {
    show(thing(OUT, IN)).unmount();

    expect(asked).not.toEqual([]);
    expect(running()).toEqual([]);
  });

  it('goes on as it was when nothing of it has changed', () => {
    const moving = { light: lightOf(thing(OUT, IN), 1), start: START };
    const { rerender } = render(<LightOnFrames {...moving} />);
    const before = asked.length;

    rerender(<LightOnFrames {...moving} />);

    expect([before, asked.length, running().length]).toEqual([4, 4, 4]);
  });
});
