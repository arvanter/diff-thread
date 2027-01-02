import { beforeAll, describe, expect, it } from 'vitest';
import {
  contrastOf,
  FILLED,
  GROUNDS,
  MARKS,
  ON_A_MARK,
  PLAIN_GROUNDS,
  WORDS,
} from './helpers/contrast.js';
import {
  colorsOfTheList,
  DARK_COLORS,
  declarationsIn,
  LIST,
  pageStyles,
  strengthsOfTheList,
  valuesOfTheList,
  type StyleDeclaration,
} from './helpers/page-styles.js';

const TONES = { light: undefined, dark: DARK_COLORS };

type Tone = keyof typeof TONES;

const BOTH: Tone[] = ['light', 'dark'];

const ENOUGH_FOR_WORDS = 4.5;
const ENOUGH_FOR_MARKS = 3;

function onEach(tops: readonly string[], grounds: readonly string[]): string[] {
  return tops.flatMap((top) => grounds.map((ground) => `${top} on ${ground}`));
}

const UNDER_THE_MOUSE = onEach(['path at faint'], ['bg', 'lane']);
const GLOW = onEach(['path at glow-near on path at glow'], ['bg', 'lane']);

const PAIRS = [
  { least: ENOUGH_FOR_WORDS, pairs: [...onEach(WORDS, GROUNDS), ...onEach(['bg'], FILLED)] },
  {
    least: ENOUGH_FOR_MARKS,
    pairs: [
      ...onEach(MARKS, GROUNDS),
      ...Object.entries(ON_A_MARK).flatMap(([ground, marks]) => onEach(marks, [ground])),
      ...onEach(['path at further', 'out at further', 'both at further'], PLAIN_GROUNDS),
      ...onEach(['ink', 'wire', 'path', 'out', 'both', 'circle', 'del'], UNDER_THE_MOUSE),
      ...onEach(['ink', 'path', 'out', 'both'], GLOW),
    ],
  },
];

interface Exception {
  pair: string;
  least: number;
  tones: readonly Tone[];
  why: string;
}

function neverNeeded(pair: string): Exception {
  const why = 'What is lit has its own ground, and a warning or a circle has its own words';

  return { pair, least: ENOUGH_FOR_WORDS, tones: ['dark'], why };
}

function onPurpose(pair: string, why: string): Exception {
  return { pair, least: ENOUGH_FOR_MARKS, tones: BOTH, why };
}

const EXCEPTIONS = [
  neverNeeded('out on risk-bg'),
  neverNeeded('both on path-bg'),
  neverNeeded('both on circle-bg'),
  neverNeeded('both on risk-bg'),
  neverNeeded('both on add-bg'),
  onPurpose('line on bg', 'It only separates two parts, or frames what is dimmed'),
  onPurpose('line on lane', 'The frame of what is dimmed'),
  onPurpose('line on card', 'It only separates two parts'),
  onPurpose('line on path-bg', 'It only separates the bar of a link from the code'),
  onPurpose('line on circle-bg', 'It only separates the bar of a circle from the code'),
  onPurpose('wire at faint on bg', 'A line that has nothing to do with the pick'),
  onPurpose('wire at faint on lane', 'A line that has nothing to do with the pick'),
  onPurpose('del at faint on bg', 'The same, between two folders, in the old code alone'),
  onPurpose('del at faint on lane', 'The same, in a story, in the old code alone'),
  onPurpose('path at faint on bg', 'The band behind a line, and the line is strong enough'),
  onPurpose('path at faint on lane', 'The band behind a line, and the line is strong enough'),
  onPurpose('wire on path at faint on bg', 'The band says which line it is, not the line'),
  onPurpose('wire on path at faint on lane', 'The band says which line it is, not the line'),
  onPurpose('ink on path', 'The frame of the main button is strong enough against the page'),
  onPurpose(
    'path at glow on bg',
    'The label in the bar names what is picked, and its frame is thick too',
  ),
  onPurpose(
    'path at glow on lane',
    'The label in the bar names what is picked, and its frame is thick too',
  ),
  {
    pair: 'both on path at glow-near on path at glow on lane',
    least: ENOUGH_FOR_MARKS,
    tones: ['dark'],
    why: 'The blur takes a part of the glow away: at the frame it has 3.14 to 1',
  },
  onPurpose('lane on bg', 'Two grounds, and a box also has a frame'),
];

let styles: StyleDeclaration[];

beforeAll(async () => {
  styles = await pageStyles();
}, 120_000);

function wrongPairs(from: readonly StyleDeclaration[]): string[] {
  return BOTH.flatMap((tone) => {
    const values = valuesOfTheList(from, TONES[tone]);

    return PAIRS.flatMap(({ least, pairs }) => {
      const meant = EXCEPTIONS.filter((one) => one.least === least && one.tones.includes(tone));
      const exceptions = meant.map(({ pair }) => pair);

      return [...new Set([...pairs, ...exceptions])].flatMap((pair) => {
        const ratio = contrastOf(pair, values);
        const isEnough = ratio >= least;
        const found = `${tone}: ${pair} has ${(Math.floor(ratio * 100) / 100).toFixed(2)} to 1`;

        if (Number.isNaN(ratio)) {
          return [`${tone}: ${pair} has a name without a value`];
        }

        if (isEnough && exceptions.includes(pair)) {
          return [`${found}, which is enough: it is no exception any more`];
        }

        return isEnough || exceptions.includes(pair)
          ? []
          : [`${found}, and needs ${String(least)}`];
      });
    });
  });
}

function neverMeasured(from: readonly StyleDeclaration[]): string[] {
  const layers = [...PAIRS.flatMap(({ pairs }) => pairs), ...EXCEPTIONS.map(({ pair }) => pair)]
    .flatMap((pair) => pair.split(' on '))
    .flatMap((layer) => layer.split(' at '));

  return [...colorsOfTheList(from), ...strengthsOfTheList(from)].filter(
    (name) => !layers.includes(name),
  );
}

async function withValue(name: string, value: string, media?: string): Promise<StyleDeclaration[]> {
  const rule = `:root {\n  --${name}: ${value};\n}\n`;
  const css = media === undefined ? rule : `@media ${media} {\n${rule}}\n`;

  return [...styles, ...(await declarationsIn(LIST, css))];
}

describe('the colors that stand together', () => {
  it('differ enough in light and in dark, but for the exceptions', () => {
    expect(wrongPairs(styles)).toEqual([]);
  });

  it('are found when one gets weaker in the list', async () => {
    expect(wrongPairs(await withValue('wire', '#74848f', DARK_COLORS))).toEqual([
      'dark: wire on path-bg has 2.86 to 1, and needs 3',
      'dark: wire on risk-bg has 2.84 to 1, and needs 3',
      'dark: wire on add-bg has 2.94 to 1, and needs 3',
    ]);
  });

  it('are found when words get weaker, and when a strength does', async () => {
    expect(wrongPairs(await withValue('mute', '#7b8892'))).toContain(
      'light: mute on bg has 3.29 to 1, and needs 4.5',
    );
    expect(wrongPairs(await withValue('strength-further', '0.5'))).toContain(
      'light: path at further on bg has 2.26 to 1, and needs 3',
    );
  });

  it('are found when an exception isn’t needed any more', async () => {
    expect(wrongPairs(await withValue('line', '#7b8892'))).toContain(
      'light: line on bg has 3.29 to 1, which is enough: it is no exception any more',
    );
  });

  it('are all that the list has', async () => {
    expect(neverMeasured(styles)).toEqual([]);
    expect(
      neverMeasured([
        ...(await withValue('brand', '#123456')),
        ...(await withValue('strength-half', '0.5')),
      ]),
    ).toEqual(['brand', 'half']);
  });

  it('need a measure of their own when a name has its own color only in dark', async () => {
    expect(neverMeasured(await withValue('in', '#123456', DARK_COLORS))).toEqual(['in']);
  });
});
