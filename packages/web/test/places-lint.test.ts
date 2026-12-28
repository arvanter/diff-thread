import { existsSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { FILES_FOR_PLACES, MADE_UP, REPO_ROOT, pageLint, rulesFor } from './helpers/page-lint.js';

const SORT_RULE = '@typescript-eslint/require-array-sort-compare';

const NOT_THE_SAME_EVERYWHERE = [
  'const now = Date.now();',
  'const now = new Date();',
  'const now = Date();',
  'const now = performance.now();',
  'const now = process.hrtime();',
  'const chance = Math.random();',
  'const order = one.localeCompare(other);',
  'const far = Math.sqrt(2);',
  'const far = Math.hypot(3, 4);',
  'const steps = Math.log2(8);',
  'const square = Math.pow(3, 2);',
  'const square = 3 ** 2;',
  'square **= 2;',
  "const far = Math['sqrt'](2);",
  'const { sqrt } = Math;',
  'const { sqrt: root } = Math;',
  'const m = Math;',
  'const far = globalThis.Math.sqrt(2);',
  'const { Math: m } = globalThis;',
  'const far = [1, 2].map(Math.sqrt);',
  'const now = globalThis.Date.now();',
  'const now = new window.Date();',
  'const { now } = Date;',
  'const now = window.performance.now();',
  'const { now } = performance;',
  'const chance = crypto.randomUUID();',
  'const order = new Intl.Collator().compare(one, other);',
  'const words = count.toLocaleString();',
  'const { localeCompare } = one;',
];

const THE_SAME_EVERYWHERE = [
  'const size = Math.abs(-1);',
  'const size = Math.ceil(1.5);',
  'const size = Math.floor(1.5);',
  'const size = Math.max(...sizes);',
  'const size = Math.min(1, 2);',
  'const size = Math.round(1.5);',
  'const size = Math.sign(-1);',
  'const size = Math.trunc(1.5);',
  'const square = 3 * 3;',
  'const order = sizes.sort((one, other) => one - other);',
];

const OTHER_FILES = [
  'packages/web/src/page.tsx',
  'packages/web/src/ui/dot.tsx',
  'packages/web/src/map/drawn-map.ts',
  'packages/web/src/map/pick/pick-text.ts',
  'packages/web/src/model/folders.ts',
];

describe('the files that work out places and lines', () => {
  it('are there, so that a new name for one brings its rule along', () => {
    const real = FILES_FOR_PLACES.filter((file) => !file.endsWith(MADE_UP));

    expect(real.filter((file) => !existsSync(path.join(REPO_ROOT, file)))).toEqual([]);
  });
});

describe.each(FILES_FOR_PLACES)('lint for places and lines, in %s', (file) => {
  let ruleHits: (code: string) => number;

  beforeAll(async () => {
    ruleHits = await pageLint(file, 'no-restricted-syntax');
  }, 120_000);

  it('reports a clock, chance, the order of a language, and numbers that browsers round differently', () => {
    expect(NOT_THE_SAME_EVERYWHERE.filter((code) => ruleHits(code) === 0)).toEqual([]);
  });

  it('allows what every browser rounds the same', () => {
    expect(THE_SAME_EVERYWHERE.filter((code) => ruleHits(code) > 0)).toEqual([]);
  });

  it('asks for a comparator on each sort, as in core', async () => {
    const [here, inCore] = await Promise.all([
      rulesFor(file),
      rulesFor('packages/core/src/pipeline/made-up.ts'),
    ]);

    expect(inCore[SORT_RULE]).toEqual([2, { ignoreStringArrays: false }]);
    expect(here[SORT_RULE]).toEqual(inCore[SORT_RULE]);
  });
});

describe.each(OTHER_FILES)('lint for places and lines, in %s', (file) => {
  it('reports nothing, as the file works out none', async () => {
    const ruleHits = await pageLint(file, 'no-restricted-syntax');

    expect(NOT_THE_SAME_EVERYWHERE.filter((code) => ruleHits(code) > 0)).toEqual([]);
  }, 120_000);
});
