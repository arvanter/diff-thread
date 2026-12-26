import { beforeAll, describe, expect, it } from 'vitest';
import {
  colorsNotOfTheSystem,
  declarationsIn,
  namesOfComponents,
  namesOnlyUnderACondition,
  namesOutsideTheList,
  namesWithAnotherValue,
  namesWithoutAValue,
  pageStyles,
  type StyleDeclaration,
} from './helpers/page-styles.js';

let styles: StyleDeclaration[];

beforeAll(async () => {
  styles = await pageStyles();
}, 120_000);

describe('reading the styles', () => {
  it('gives each declaration as it is written, with its place', async () => {
    const css =
      '@media (max-width: 800px) {\n  .card,\n  .box {\n    margin:\n      0 4px;\n  }\n}\n';

    expect(await declarationsIn('map/card.module.css', css)).toEqual([
      {
        file: 'map/card.module.css',
        line: 4,
        selector: '.card, .box',
        property: 'margin',
        value: '0 4px',
        media: ['(max-width: 800px)'],
      },
    ]);
  });
});

describe('the names of the values', () => {
  it('get their value in the list and nowhere else', () => {
    expect(styles.map(({ file }) => file)).toContain('ui/values.css');
    expect(namesOutsideTheList(styles)).toEqual([]);
  });

  it('can’t get a second value in another file, but the local helpers and React Flow’s can', async () => {
    const css = '.card {\n  --space-near: 9px;\n  --lit: red;\n  --xy-edge-stroke: red;\n}\n';

    expect(namesOutsideTheList(await declarationsIn('map/card.css', css))).toEqual([
      'packages/web/src/map/card.css:2 gives --space-near a value. Only packages/web/src/ui/values.css may.',
    ]);
  });

  it('have a value in dark colors only next to one in light colors', () => {
    expect(namesOnlyUnderACondition(styles)).toEqual([]);
  });

  it('can’t have a value in dark colors alone', async () => {
    const css =
      ':root {\n  --ink: black;\n}\n\n@media (prefers-color-scheme: dark) {\n  :root {\n    --ink: white;\n    --glow: white;\n  }\n}\n';

    expect(namesOnlyUnderACondition(await declarationsIn('ui/values.css', css))).toEqual([
      'packages/web/src/ui/values.css:8 gives --glow a value for (prefers-color-scheme: dark) alone.',
    ]);
  });

  it('have one value in the list, and at most one more for dark colors', () => {
    expect(namesWithAnotherValue(styles)).toEqual([]);
  });

  it('can’t have a second value in the list, for a part of the page or for another condition', async () => {
    const css =
      ':root {\n  --ink: black;\n  --ink: gray;\n}\n\n.card {\n  --ink: red;\n}\n\n@media (prefers-color-scheme: dark) {\n  :root {\n    --ink: white;\n    --ink: silver;\n  }\n}\n\n@media (max-width: 879px) {\n  :root {\n    --ink: blue;\n  }\n}\n';

    expect(namesWithAnotherValue(await declarationsIn('ui/values.css', css))).toEqual([
      'packages/web/src/ui/values.css:3 gives --ink another value. It may have one, and one for dark colors.',
      'packages/web/src/ui/values.css:7 gives --ink another value. It may have one, and one for dark colors.',
      'packages/web/src/ui/values.css:13 gives --ink another value. It may have one, and one for dark colors.',
      'packages/web/src/ui/values.css:19 gives --ink another value. It may have one, and one for dark colors.',
    ]);
  });

  it('are there for every style that uses one', () => {
    expect(namesWithoutAValue(styles, namesOfComponents())).toEqual([]);
  });

  it('can’t be mistyped, also with a value to fall back on', async () => {
    const css =
      '.card {\n  gap: var(--space-naer);\n  padding: 0 calc(var(--space-near) + var( --space-naer, 8px));\n}\n';
    const planted = await declarationsIn('map/card.css', css);

    expect(namesWithoutAValue([...styles, ...planted], namesOfComponents())).toEqual([
      'packages/web/src/map/card.css:2 uses --space-naer, which has no value.',
      'packages/web/src/map/card.css:3 uses --space-naer, which has no value.',
    ]);
  });

  it('can’t miss a dash, and are read in capitals too', async () => {
    const css = '.card {\n  gap: var(-space-near);\n  margin: VAR(--space-naer);\n}\n';
    const planted = await declarationsIn('map/card.css', css);

    expect(namesWithoutAValue([...styles, ...planted], namesOfComponents())).toEqual([
      'packages/web/src/map/card.css:2 uses -space-near, which has no value.',
      'packages/web/src/map/card.css:3 uses --space-naer, which has no value.',
    ]);
  });

  it('have no value when the component that gives it one stops doing so', () => {
    expect(namesWithoutAValue(styles, [])).toContainEqual(
      expect.stringContaining('uses --panel-width, which has no value.'),
    );
  });
});

describe('the colors of the list in high contrast', () => {
  it('are each one of the reader’s system', () => {
    expect(styles.map(({ media }) => media.join())).toContain('(forced-colors: active)');
    expect(colorsNotOfTheSystem(styles)).toEqual([]);
  });

  it('can’t miss one, and can’t have one of the page', async () => {
    const css =
      ':root {\n  --ink: #16202a;\n  --wire: #7b8892;\n  --path: #2b50c8;\n  --in: var(--path);\n}\n\n@media (forced-colors: active) {\n  :root {\n    --ink: CanvasText;\n    --path: blue;\n  }\n}\n';

    expect(colorsNotOfTheSystem(await declarationsIn('ui/values.css', css))).toEqual([
      '--wire is #7b8892 in high contrast. In packages/web/src/ui/values.css it needs one of these there: Canvas, CanvasText, GrayText, Highlight.',
      '--path is blue in high contrast. In packages/web/src/ui/values.css it needs one of these there: Canvas, CanvasText, GrayText, Highlight.',
    ]);
  });

  it('have one value there, like in light and in dark', async () => {
    const css =
      ':root {\n  --ink: #16202a;\n}\n\n@media (forced-colors: active) {\n  :root {\n    --ink: CanvasText;\n    --ink: GrayText;\n  }\n}\n';

    expect(namesWithAnotherValue(await declarationsIn('ui/values.css', css))).toEqual([
      'packages/web/src/ui/values.css:8 gives --ink another value. It may have one for high contrast colors.',
    ]);
  });
});
