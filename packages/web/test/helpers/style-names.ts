import { TableRowKind } from '../../src/code/table-rows.js';
import { RowKind } from '../../src/map/card-text.js';
import { LineKind } from '../../src/map/story-lines.js';

export const LIST_OF_NAMES = 'packages/web/test/helpers/style-names.ts';

interface Allowed {
  why: string;
}

/** What the tests may still find by the name of a style. */
export interface StyleNames {
  /** Of parts that have no entry in `parts.ts`. Nearly all have one place on the page. */
  ofOnePlace: readonly string[];
  /** `name` is the whole of it, or the start with `*` behind it. */
  allowed: readonly (Allowed & { name: string })[];
  /** From the root of the repo. Nothing on a page is looked for there. */
  filesAboutStyles: readonly (Allowed & { file: string })[];
  /** Where a test asks which styles something has. */
  asked: readonly (Allowed & { file: string; asks: string })[];
}

export const STYLE_NAMES: StyleNames = {
  ofOnePlace: [
    'card-row',
    'circle',
    'code-links',
    'code-panel',
    'code-table',
    'escape',
    'line',
    'line-start',
    'line-text',
    'map-and-panel',
    'map-status',
    'name-line',
    'number',
    'opened-line',
    'panel-grip',
    'part-of-code',
    'path-lines',
    'path-on-top',
    'path-svg',
    'place-row',
    'pressable-line',
    'stories',
    'story',
    'story-lines',
    'story-size',
  ],
  allowed: [
    {
      name: 'visually-hidden',
      why: 'Nothing else says that words are only read out.',
    },
    {
      name: 'react-flow__*',
      why: 'The names are React Flow’s own, and no build of the page changes them.',
    },
  ],
  filesAboutStyles: [
    {
      file: 'packages/web/test/color-jobs.test.ts',
      why: 'It has styles that are made up.',
    },
    {
      file: 'packages/web/test/finders.test.ts',
      why: 'It has tests that are made up.',
    },
    {
      file: 'packages/web/test/map/boxes/box-looks.test.ts',
      why: 'It reads the rules for a box of files.',
    },
    {
      file: 'packages/web/test/page-styles.test.ts',
      why: 'It has styles that are made up.',
    },
    {
      file: 'packages/web/test/values.test.ts',
      why: 'It reads one rule of the style file.',
    },
    {
      file: 'packages/web/test/helpers/color-jobs.ts',
      why: 'It names the rule that may have a color of its own.',
    },
    {
      file: 'packages/web/test/helpers/listed-values.ts',
      why: 'It names the rules that may have a value of their own.',
    },
  ],
  asked: [
    {
      file: 'packages/web/test/code/code-panel.test.tsx',
      asks: 'className',
      why: 'The test expects that a note that is no warning has no style of its own.',
    },
  ],
};

/** What the check of the names in the styles lets pass. */
export interface StyleExceptions {
  /** Styled for the whole page, and given by no component of it. */
  ofLibraries: readonly (Allowed & { name: string })[];
  /** Given by a component, and styled nowhere. */
  withoutStyle: readonly (Allowed & { name: string })[];
  /** All that a file, from `src/`, puts together while the page runs. */
  putTogether: readonly (Allowed & { file: string; names: readonly string[] })[];
  /** Files, from `src/`, with a component that is told the name of its style. */
  fromOutside: readonly (Allowed & { file: string })[];
}

export const STYLE_EXCEPTIONS: StyleExceptions = {
  ofLibraries: [
    { name: 'react-flow', why: 'React Flow gives it to the map.' },
    { name: 'react-flow__attribution', why: 'React Flow gives it to its own name on the map.' },
  ],
  withoutStyle: [
    ...['card-words', 'editor-words'].map((name) => ({ name, why: 'It only holds words.' })),
    ...['card-row-change', 'card-row-fact'].map((name) => ({
      name,
      why: 'The row looks like every row of a card.',
    })),
    { name: 'lines-read', why: 'The line looks like every line of the map.' },
    ...['owner-row', 'hidden-row', 'missing-row'].map((name) => ({
      name,
      why: 'The row looks like every label between the lines of code.',
    })),
  ],
  putTogether: [
    {
      file: 'map/card.tsx',
      names: Object.values(RowKind).map((kind) => `card-row-${kind}`),
      why: 'By the kind of a row.',
    },
    {
      file: 'map/story-lines.tsx',
      names: Object.values(LineKind).map((kind) => `lines-${kind}`),
      why: 'By the kind of a line.',
    },
    {
      file: 'code/code-table.tsx',
      names: Object.values(TableRowKind)
        .filter((kind) => kind !== TableRowKind.line)
        .map((kind) => `${kind}-row`),
      why: 'By the kind of a label. A line of code isn’t one.',
    },
  ],
  fromOutside: [],
};
