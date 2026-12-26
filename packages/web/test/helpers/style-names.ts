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
      file: 'packages/web/test/page-styles.test.ts',
      why: 'It has styles that are made up.',
    },
    {
      file: 'packages/web/test/values.test.ts',
      why: 'It reads one rule of the style file.',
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
