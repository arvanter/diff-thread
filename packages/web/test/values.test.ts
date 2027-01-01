import { beforeAll, describe, expect, it } from 'vitest';
import { ROOM_FOR_DOT } from '../src/map/card-text.js';
import { LARGEST_SMALL_DOT } from '../src/ui/dot.js';
import * as values from '../src/ui/values.js';
import { LIST, declarationsIn, pageStyles, type StyleDeclaration } from './helpers/page-styles.js';

/** From the keys of each object in `ui/values.ts` to the name in the styles. */
const NAMES: Readonly<Record<string, (key: string, part?: string) => string>> = {
  TEXT: (key, part = '') => (part === 'size' ? `--text-${key}` : `--text-${key}-${part}`),
  SPACE: (key) => `--space-${key}`,
  STROKE: (key) => `--stroke-${key}`,
  SIGN: (key) => `--${key}`,
  PRESS: (key) => `--${key}`,
};

interface Counted {
  keys: [string, string?];
  counted: unknown;
}

function countedIn(list: object): Counted[] {
  return Object.entries(list).flatMap(([key, value]: [string, unknown]): Counted[] =>
    typeof value === 'object' && value !== null
      ? Object.entries(value).map(([part, counted]: [string, unknown]) => ({
          keys: [key, part],
          counted,
        }))
      : [{ keys: [key], counted: value }],
  );
}

function differences(exported: object, styles: readonly StyleDeclaration[]): string[] {
  const drawn = new Map(
    styles
      .filter(
        ({ file, media, selector }) => file === LIST && selector === ':root' && media.length === 0,
      )
      .map(({ property, value }) => [property, value]),
  );

  return Object.entries(exported).flatMap(([list, numbers]: [string, object]) => {
    const nameOf = NAMES[list];

    if (nameOf === undefined) {
      return [`${list} in ui/values.ts has no way to its names in ${LIST}.`];
    }

    return countedIn(numbers)
      .map(({ keys, counted }) => ({ name: nameOf(...keys), counted: `${String(counted)}px` }))
      .filter(({ name, counted }) => drawn.get(name) !== counted)
      .map(
        ({ name, counted }) =>
          `${name} is ${counted} in ui/values.ts and ${drawn.get(name) ?? 'missing'} in ${LIST}.`,
      );
  });
}

let styles: StyleDeclaration[];

beforeAll(async () => {
  styles = await pageStyles();
}, 120_000);

describe('the sizes that the TypeScript counts with', () => {
  it('are those that the styles draw with', () => {
    expect(differences(values, styles)).toEqual([]);
  });

  it('can’t change in one of the two files alone', async () => {
    const css =
      ':root {\n  --space-near: 9px;\n  --text-label: 13px;\n  --text-label-line: 21px;\n  --press-small: 24px;\n}\n\n@media (prefers-color-scheme: dark) {\n  :root {\n    --press-small: 25px;\n  }\n}\n';
    const counted = {
      SPACE: { near: 8 },
      TEXT: { label: { size: 14, line: 20 } },
      PRESS: { 'press-small': 24 },
    };

    expect(differences(counted, await declarationsIn(LIST, css))).toEqual([
      '--space-near is 8px in ui/values.ts and 9px in ui/values.css.',
      '--text-label is 14px in ui/values.ts and 13px in ui/values.css.',
      '--text-label-line is 20px in ui/values.ts and 21px in ui/values.css.',
    ]);
  });

  it('can’t have a name that the styles don’t have, or a list without names', () => {
    expect(
      differences({ STROKE: { wide: 1 }, TEXT: { label: 13 }, ICON: { arrow: 8 } }, styles),
    ).toEqual([
      '--stroke-wide is 1px in ui/values.ts and missing in ui/values.css.',
      '--text-label- is 13px in ui/values.ts and missing in ui/values.css.',
      'ICON in ui/values.ts has no way to its names in ui/values.css.',
    ]);
  });

  it('leave a dot the room that the styles leave it, which the largest one fills', () => {
    const drawn = styles.filter(
      ({ selector, property }) =>
        selector === '.card-top:has([data-is-warned])' && property === 'padding-right',
    );

    expect(drawn.map(({ value }) => value)).toEqual([`${String(ROOM_FOR_DOT)}px`]);
    expect(LARGEST_SMALL_DOT).toBe(ROOM_FOR_DOT);
  });
});
