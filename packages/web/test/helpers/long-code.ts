import type { ReviewPackage } from '@diffthread/core/types';
import { markedFile, type MarkedFile } from './marked-file.js';
import {
  call,
  fullStep,
  modified,
  packageOf,
  story,
  symbolAt,
  unchanged,
  useAt,
} from './review-package.js';
import { onBothSides } from './small-change.js';

const WORDS = 'words that take more than one line of the panel, '.repeat(4);

const long = symbolAt('src/long.ts', 'long');
const helper = symbolAt('src/helper.ts', 'helper');
const main = symbolAt('src/main.ts', 'main');

const helperFile = markedFile('src/helper.ts', [
  '-export const helper = () => 1;',
  '+export const helper = () => 2;',
]);

const mainFile = markedFile('src/main.ts', [' import "./long";', ' ', ' long();']);

function longFile(groups: number): MarkedFile {
  return markedFile('src/long.ts', [
    ' export function long() {',
    ...Array.from({ length: groups }, (_, index) => String(index + 1)).flatMap((number) => [
      `   keep(${number});`,
      `-  before(${number}, '${WORDS}');`,
      `+  after(${number}, '${WORDS}');`,
      `+  also(${number});`,
    ]),
    ' }',
  ]);
}

/** `main` calls `long`, which has a change in each group of four lines, and calls `helper`. */
export function longCode(groups = 300): ReviewPackage {
  const file = longFile(groups);

  return packageOf(
    {
      stories: [
        story(
          modified(long, file.hunk(1, 4 * groups)),
          fullStep(modified(helper, helperFile.hunk()), 1),
        ),
      ],
      edgeUses: [
        { edge: call(long, helper), uses: [useAt(2)] },
        { edge: call(main, long), uses: [useAt(3)] },
      ],
      symbolRanges: [
        onBothSides(helper, [1, 1]),
        onBothSides(long, [1, 2 * groups + 2], [1, 3 * groups + 2]),
        onBothSides(main, [3, 3]),
      ],
      context: { symbols: [unchanged(main, 3)], edges: [], frontier: [] },
    },
    { sources: [helperFile, file, mainFile].map(({ source }) => source) },
  );
}
