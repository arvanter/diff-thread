import { beforeAll, describe, expect, it } from 'vitest';
import { componentExceptionsWithoutUse, looksOfComponents } from './helpers/component-looks.js';
import {
  exceptionsWithoutUse,
  namesTheCheckDoesNotKnow,
  valuesOnNoList,
} from './helpers/listed-values.js';
import {
  LIST,
  colorsNotOfTheSystem,
  declarationsIn,
  differencesInDark,
  namesOfComponents,
  namesOnlyUnderACondition,
  namesOutsideTheList,
  namesWithAnotherValue,
  namesWithoutAValue,
  pageCode,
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
      ":root {\n  --ink: black;\n  --ink: gray;\n}\n\n.card {\n  --ink: red;\n}\n\n@media (prefers-color-scheme: dark) {\n  :root:where(:not([data-theme='light'])) {\n    --ink: white;\n    --ink: silver;\n  }\n}\n\n@media (max-width: 879px) {\n  :root {\n    --ink: blue;\n  }\n}\n";

    expect(namesWithAnotherValue(await declarationsIn('ui/values.css', css))).toEqual([
      'packages/web/src/ui/values.css:3 gives --ink another value. It may have one, and one for dark colors.',
      'packages/web/src/ui/values.css:7 gives --ink another value. It may have one, and one for dark colors.',
      'packages/web/src/ui/values.css:13 gives --ink another value. It may have one, and one for dark colors.',
      'packages/web/src/ui/values.css:19 gives --ink another value. It may have one, and one for dark colors.',
    ]);
  });

  it('are the same in dark colors, whether the system or the reviewer asks for them', () => {
    expect(differencesInDark(styles)).toEqual([]);
  });

  it('can’t differ between the two lists of dark colors, or be missing in one', async () => {
    const css =
      "@media (prefers-color-scheme: dark) {\n  :root:where(:not([data-theme='light'])) {\n    --ink: white;\n    --bg: black;\n  }\n}\n\n:root:where([data-theme='dark']) {\n  --ink: silver;\n  --line: gray;\n}\n";

    expect(differencesInDark(await declarationsIn('ui/values.css', css))).toEqual([
      '--bg is black where the system is dark, and missing where the reviewer chose dark.',
      '--ink is white where the system is dark, and silver where the reviewer chose dark.',
      '--line is missing where the system is dark, and gray where the reviewer chose dark.',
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

const HOW_TO_ADD = 'docs/designs/design-system.md says what each value is for and how to add one.';
const IN_TEXT_SIZES = `Look in the text sizes (--text-…) in packages/web/src/ui/values.css. ${HOW_TO_ADD}`;
const IN_FONTS = `Look in the fonts (--font-…) in packages/web/src/ui/values.css. ${HOW_TO_ADD}`;
const IN_WEIGHTS = `Look in “Text” in docs/designs/design-system.md, which has 400, 500 and 600. ${HOW_TO_ADD}`;
const IN_SPACES = `Look in the spaces (--space-…) in packages/web/src/ui/values.css. ${HOW_TO_ADD}`;
const IN_CORNERS = `Look in the corners (--corner-…) in packages/web/src/ui/values.css. ${HOW_TO_ADD}`;
const IN_LINES = `Look in the line widths (--stroke-…) in packages/web/src/ui/values.css. ${HOW_TO_ADD}`;
const IN_DISTANCES = `Look in the spaces (--space-…) or the line widths (--stroke-…) in packages/web/src/ui/values.css. ${HOW_TO_ADD}`;
const IN_DASHES = `Look in the dashes (--dash-…) in packages/web/src/ui/values.css. ${HOW_TO_ADD}`;
const IN_TIMES = `Look in the times (--time-…) and the curve (--ease) in packages/web/src/ui/values.css. ${HOW_TO_ADD}`;
const IN_BLURS = `Look in the blurs (--glow-…-blur) in packages/web/src/ui/values.css, each inside blur(). ${HOW_TO_ADD}`;
const IN_COLORS = `Look in the colors in packages/web/src/ui/values.css. ${HOW_TO_ADD}`;

/** What the check says of each of these rules for `.card` when it stands alone. */
async function wrongWith(...rules: string[]): Promise<string[]> {
  const read = rules.map((rule) => declarationsIn('map/card.css', `.card { ${rule} }`));

  return (await Promise.all(read)).flatMap((styles) =>
    valuesOnNoList(styles).map((message) =>
      message.replace('packages/web/src/map/card.css:1 .card ', ''),
    ),
  );
}

describe('the values of the styles', () => {
  it('are all on the list, but for the exceptions', () => {
    expect(styles.length).toBeGreaterThan(800);
    expect(valuesOnNoList(styles)).toEqual([]);
  });

  it('are found with their place when they aren’t on it', async () => {
    const css = '.card,\n.box {\n  margin: 0;\n  padding: 0 10px;\n}\n';

    expect(valuesOnNoList(await declarationsIn('map/card.css', css))).toEqual([
      `packages/web/src/map/card.css:4 .card, .box { padding: 0 10px } has 10px, which isn’t on the list. ${IN_SPACES}`,
    ]);
  });

  it('can’t be a text size of its own, also inside a font', async () => {
    expect(
      await wrongWith(
        'font-size: 14px',
        'font-size: 0.9em',
        'font-size: small',
        'font-size: var(--space-inside)',
        'font: 400 15px/1.45 var(--font-words)',
        'letter-spacing: 0.02em',
      ),
    ).toEqual([
      `{ font-size: 14px } has 14px, which isn’t on the list. ${IN_TEXT_SIZES}`,
      `{ font-size: 0.9em } has 0.9em, which isn’t on the list. ${IN_TEXT_SIZES}`,
      `{ font-size: small } has small, which isn’t on the list. ${IN_TEXT_SIZES}`,
      `{ font-size: var(--space-inside) } has var(--space-inside), which isn’t on the list. ${IN_TEXT_SIZES}`,
      `{ font: 400 15px/1.45 var(--font-words) } isn’t a weight, a text size / its line and a font, each from its list. ${IN_TEXT_SIZES}`,
      `{ letter-spacing: 0.02em } has 0.02em, which isn’t on the list. ${IN_TEXT_SIZES}`,
    ]);
  });

  it('can’t be the line of another text size, or none', async () => {
    const code = '--text-code: var(--text-caption)';

    expect(
      await wrongWith(
        `font-size: var(--text-label); line-height: var(--text-body-line); ${code}`,
        `font-size: var(--text-label); line-height: 1.5; ${code}`,
        `font-size: var(--text-label); ${code}`,
        `font: 400 var(--text-label) / var(--text-body-line) var(--font-code); ${code}`,
      ),
    ).toEqual([
      `{ line-height: var(--text-body-line) } has var(--text-body-line) for a text of var(--text-label). ${IN_TEXT_SIZES}`,
      `{ line-height: 1.5 } has 1.5 for a text of var(--text-label). ${IN_TEXT_SIZES}`,
      `{ font-size: var(--text-label) } needs line-height: var(--text-label-line). ${IN_TEXT_SIZES}`,
      `{ font: 400 var(--text-label) / var(--text-body-line) var(--font-code) } has var(--text-body-line) for a text of var(--text-label). ${IN_TEXT_SIZES}`,
    ]);
  });

  it('can’t miss the size for code inside a text, or have another one', async () => {
    expect(
      await wrongWith(
        'font-size: var(--text-lead); line-height: var(--text-lead-line)',
        'font: 400 var(--text-label) / var(--text-label-line) var(--font-code)',
        'font: 400 var(--text-body) / var(--text-body-line) var(--font-words); --text-code: var(--text-body)',
      ),
    ).toEqual([
      `{ font-size: var(--text-lead) } needs --text-code: var(--text-body). ${IN_TEXT_SIZES}`,
      `{ font: 400 var(--text-label) / var(--text-label-line) var(--font-code) } needs --text-code: var(--text-caption). ${IN_TEXT_SIZES}`,
      `{ --text-code: var(--text-body) } has var(--text-body) for a text of var(--text-body). ${IN_TEXT_SIZES}`,
    ]);
  });

  it('can’t be a font or a weight of their own', async () => {
    const text = 'var(--text-body) / var(--text-body-line)';

    expect(
      await wrongWith(
        'font-family: system-ui, sans-serif',
        `font: 400 ${text} monospace`,
        `font: 700 ${text} var(--font-words); --text-code: var(--text-label)`,
        'font-weight: 700',
        'font-weight: bold',
      ),
    ).toEqual([
      `{ font-family: system-ui, sans-serif } has system-ui, sans-serif, which isn’t on the list. ${IN_FONTS}`,
      `{ font: 400 ${text} monospace } isn’t a weight, a text size / its line and a font, each from its list. ${IN_TEXT_SIZES}`,
      `{ font: 700 ${text} var(--font-words) } has 700, which isn’t on the list. ${IN_WEIGHTS}`,
      `{ font-weight: 700 } has 700, which isn’t on the list. ${IN_WEIGHTS}`,
      `{ font-weight: bold } has bold, which isn’t on the list. ${IN_WEIGHTS}`,
    ]);
  });

  it('can’t be a padding, a margin or a gap of their own', async () => {
    expect(
      await wrongWith(
        'padding: var(--space-near) 10px',
        'padding-block: 2px',
        'margin: -16px auto 0',
        'gap: 1.6em',
        'row-gap: 2%',
        'margin-left: var(--stroke-frame)',
        'padding-top: var(--space-near, 8px)',
      ),
    ).toEqual([
      `{ padding: var(--space-near) 10px } has 10px, which isn’t on the list. ${IN_SPACES}`,
      `{ padding-block: 2px } has 2px, which isn’t on the list. ${IN_SPACES}`,
      `{ margin: -16px auto 0 } has -16px, which isn’t on the list. ${IN_SPACES}`,
      `{ gap: 1.6em } has 1.6em, which isn’t on the list. ${IN_SPACES}`,
      `{ row-gap: 2% } has 2%, which isn’t on the list. ${IN_SPACES}`,
      `{ margin-left: var(--stroke-frame) } has var(--stroke-frame), which isn’t on the list. ${IN_SPACES}`,
      `{ padding-top: var(--space-near, 8px) } has var(--space-near, 8px), which isn’t on the list. ${IN_SPACES}`,
    ]);
  });

  it('can’t be on the wrong list behind a name of its own for a side or a ground', async () => {
    expect(
      await wrongWith(
        '--side: 10px',
        '--side: var(--stroke-frame)',
        'padding: calc(var(--side) - 1px)',
        '--ground: var(--space-near)',
        '--side: var(--space-near)',
        'padding: 0 calc(var(--side) - var(--stroke-frame))',
        '--ground: var(--lane)',
      ),
    ).toEqual([
      `{ --side: 10px } has 10px, which isn’t on the list. ${IN_SPACES}`,
      `{ --side: var(--stroke-frame) } has var(--stroke-frame), which isn’t on the list. ${IN_SPACES}`,
      `{ padding: calc(var(--side) - 1px) } has calc(var(--side) - 1px), which isn’t on the list. ${IN_SPACES}`,
      `{ --ground: var(--space-near) } has var(--space-near), which isn’t on the list. ${IN_COLORS}`,
    ]);
  });

  it('can’t be a corner of their own, one in percent, or one with the name of a space', async () => {
    expect(
      await wrongWith(
        'border-radius: 6px',
        'border-radius: 50%',
        'border-radius: var(--space-near)',
        'border-top-left-radius: 1px',
      ),
    ).toEqual([
      `{ border-radius: 6px } has 6px, which isn’t on the list. ${IN_CORNERS}`,
      `{ border-radius: 50% } has 50%, which isn’t on the list. ${IN_CORNERS}`,
      `{ border-radius: var(--space-near) } has var(--space-near), which isn’t on the list. ${IN_CORNERS}`,
      `{ border-top-left-radius: 1px } has 1px, which isn’t on the list. ${IN_CORNERS}`,
    ]);
  });

  it('can’t be the width of a frame, an outline, a shadow, a line or a part of a gradient', async () => {
    expect(
      await wrongWith(
        'border: 1px solid var(--line)',
        'border: thin solid var(--line)',
        'border-left: var(--space-tight) solid var(--path)',
        'border-width: 0 2px 2px 0',
        'outline: calc(1px + var(--stroke-lit)) solid var(--path)',
        'outline-offset: 1px',
        'box-shadow: inset 0 0 4px var(--stroke-frame) var(--ink)',
        '--frame: 0 0 0 2px var(--lit)',
        'stroke-width: 2.5',
        'text-decoration: underline 2px',
        'background: linear-gradient(to right, var(--path) 5px, var(--path-bg) var(--stroke-stripe))',
      ),
    ).toEqual([
      `{ border: 1px solid var(--line) } has 1px, which isn’t on the list. ${IN_LINES}`,
      `{ border: thin solid var(--line) } has thin, which isn’t on the list. ${IN_LINES}`,
      `{ border-left: var(--space-tight) solid var(--path) } has var(--space-tight), which isn’t on the list. ${IN_LINES}`,
      `{ border-width: 0 2px 2px 0 } has 2px, which isn’t on the list. ${IN_LINES}`,
      `{ border-width: 0 2px 2px 0 } has 2px, which isn’t on the list. ${IN_LINES}`,
      `{ outline: calc(1px + var(--stroke-lit)) solid var(--path) } has calc(1px + var(--stroke-lit)), which isn’t on the list. ${IN_LINES}`,
      `{ outline-offset: 1px } has 1px, which isn’t on the list. ${IN_DISTANCES}`,
      `{ box-shadow: inset 0 0 4px var(--stroke-frame) var(--ink) } has 4px, which isn’t on the list. ${IN_LINES}`,
      `{ --frame: 0 0 0 2px var(--lit) } has 2px, which isn’t on the list. ${IN_LINES}`,
      `{ stroke-width: 2.5 } has 2.5, which isn’t on the list. ${IN_LINES}`,
      `{ text-decoration: underline 2px } has 2px, which isn’t on the list. ${IN_LINES}`,
      `{ background: linear-gradient(to right, var(--path) 5px, var(--path-bg) var(--stroke-stripe)) } has 5px, which isn’t on the list. ${IN_LINES}`,
    ]);
  });

  it('can’t be a dash, a time or a curve of their own', async () => {
    expect(
      await wrongWith(
        'stroke-dasharray: 3 3',
        'transition: transform 0.2s var(--ease)',
        'transition: transform var(--time-quick) ease-in-out',
        'transition: transform var(--time-quick) cubic-bezier(0, 0, 1, 1)',
        'transition: transform var(--time-quick)',
      ),
    ).toEqual([
      `{ stroke-dasharray: 3 3 } has 3 3, which isn’t on the list. ${IN_DASHES}`,
      `{ transition: transform 0.2s var(--ease) } has 0.2s, which isn’t on the list. ${IN_TIMES}`,
      `{ transition: transform var(--time-quick) ease-in-out } has ease-in-out, which isn’t on the list. ${IN_TIMES}`,
      `{ transition: transform var(--time-quick) cubic-bezier(0, 0, 1, 1) } has cubic-bezier(0, 0, 1, 1), which isn’t on the list. ${IN_TIMES}`,
      `{ transition: transform var(--time-quick) } has a time without var(--ease). ${IN_TIMES}`,
    ]);
  });

  it('can’t be a color with the name of something else', async () => {
    expect(await wrongWith('color: var(--space-near)', '--lit: var(--stroke-lit)')).toEqual([
      `{ color: var(--space-near) } has var(--space-near), which isn’t on the list. ${IN_COLORS}`,
      `{ --lit: var(--stroke-lit) } has var(--stroke-lit), which isn’t on the list. ${IN_COLORS}`,
    ]);
  });

  it('can’t be a blur of their own, another filter, or a name that is no blur or stands alone', async () => {
    expect(await wrongWith('filter: blur(var(--glow-far-blur))', 'filter: none')).toEqual([]);
    expect(
      await wrongWith(
        'filter: blur(9px)',
        'filter: brightness(1.2)',
        'filter: blur(var(--glow-far-blur)) drop-shadow(0 0 var(--stroke-lit) var(--path))',
        'filter: blur(var(--glow-far-out))',
        'filter: blur(calc(2 * var(--glow-far-blur)))',
        'filter: var(--glow-far-blur)',
      ),
    ).toEqual([
      `{ filter: blur(9px) } has blur(9px), which isn’t on the list. ${IN_BLURS}`,
      `{ filter: brightness(1.2) } has brightness(1.2), which isn’t on the list. ${IN_BLURS}`,
      `{ filter: blur(var(--glow-far-blur)) drop-shadow(0 0 var(--stroke-lit) var(--path)) } has drop-shadow(0 0 var(--stroke-lit) var(--path)), which isn’t on the list. ${IN_BLURS}`,
      `{ filter: blur(var(--glow-far-out)) } has blur(var(--glow-far-out)), which isn’t on the list. ${IN_BLURS}`,
      `{ filter: blur(calc(2 * var(--glow-far-blur))) } has blur(calc(2 * var(--glow-far-blur))), which isn’t on the list. ${IN_BLURS}`,
      `{ filter: var(--glow-far-blur) } has var(--glow-far-blur), which isn’t on the list. ${IN_BLURS}`,
    ]);
  });

  it('can be a corner and how far the glow reaches out, but no other sum with either', async () => {
    expect(
      await wrongWith(
        'border-radius: calc(var(--corner-box) + var(--glow-near-out))',
        'border-radius: calc(var(--corner-control) + var(--glow-far-out))',
      ),
    ).toEqual([]);
    expect(
      await wrongWith(
        'border-radius: calc(var(--corner-box) + var(--glow-far-blur))',
        'border-radius: calc(var(--corner-box) + var(--space-near))',
        'border-radius: var(--glow-far-out)',
        'border-radius: calc(2 * var(--glow-far-out))',
        'padding: calc(var(--space-near) + var(--glow-far-out))',
      ),
    ).toEqual([
      `{ border-radius: calc(var(--corner-box) + var(--glow-far-blur)) } has calc(var(--corner-box) + var(--glow-far-blur)), which isn’t on the list. ${IN_CORNERS}`,
      `{ border-radius: calc(var(--corner-box) + var(--space-near)) } has calc(var(--corner-box) + var(--space-near)), which isn’t on the list. ${IN_CORNERS}`,
      `{ border-radius: var(--glow-far-out) } has var(--glow-far-out), which isn’t on the list. ${IN_CORNERS}`,
      `{ border-radius: calc(2 * var(--glow-far-out)) } has calc(2 * var(--glow-far-out)), which isn’t on the list. ${IN_CORNERS}`,
      `{ padding: calc(var(--space-near) + var(--glow-far-out)) } has calc(var(--space-near) + var(--glow-far-out)), which isn’t on the list. ${IN_SPACES}`,
    ]);
  });

  it('can’t be a corner less the glow, or with more than one of its sizes', async () => {
    const sums = [
      'calc(var(--corner-control) - var(--glow-near-out))',
      'calc(var(--corner-box) + 3 * var(--glow-near-out))',
      'calc(var(--corner-box) + var(--glow-near-out) + var(--glow-far-out))',
    ];

    expect(await wrongWith(...sums.map((sum) => `border-radius: ${sum}`))).toEqual(
      sums.map(
        (sum) => `{ border-radius: ${sum} } has ${sum}, which isn’t on the list. ${IN_CORNERS}`,
      ),
    );
  });

  it('can’t be a color with the name of a size of the glow', async () => {
    expect(await wrongWith('color: var(--glow-near-out)', 'fill: var(--glow-far-blur)')).toEqual([
      `{ color: var(--glow-near-out) } has var(--glow-near-out), which isn’t on the list. ${IN_COLORS}`,
      `{ fill: var(--glow-far-blur) } has var(--glow-far-blur), which isn’t on the list. ${IN_COLORS}`,
    ]);
  });

  it('can be a sum of names, but not with a number of its own or another factor', async () => {
    expect(
      await wrongWith(
        'margin: 0 calc(-1 * var(--space-near))',
        'padding: calc(2 * var(--space-inside) + var(--text-body-line)) calc(var(--space-inside) - var(--stroke-frame))',
        'padding: calc((var(--text-body-line) - var(--icon-arrow)) / 2 - var(--space-hair) / 2) 0 0',
        'box-shadow: 0 0 0 calc(3 * var(--stroke-lit)) var(--ink)',
      ),
    ).toEqual([]);
    expect(
      await wrongWith(
        'padding: calc(var(--space-inside) + 3px)',
        'padding: calc(1.25 * var(--space-near))',
        'padding: calc(var(--space-part) / 3)',
        'padding: calc(var(--space-near) + var(--corner-mark))',
        'padding: calc(2 * var(--stroke-frame))',
        'padding: min(var(--space-near), 2vw)',
      ),
    ).toEqual([
      `{ padding: calc(var(--space-inside) + 3px) } has calc(var(--space-inside) + 3px), which isn’t on the list. ${IN_SPACES}`,
      `{ padding: calc(1.25 * var(--space-near)) } has calc(1.25 * var(--space-near)), which isn’t on the list. ${IN_SPACES}`,
      `{ padding: calc(var(--space-part) / 3) } has calc(var(--space-part) / 3), which isn’t on the list. ${IN_SPACES}`,
      `{ padding: calc(var(--space-near) + var(--corner-mark)) } has calc(var(--space-near) + var(--corner-mark)), which isn’t on the list. ${IN_SPACES}`,
      `{ padding: calc(2 * var(--stroke-frame)) } has calc(2 * var(--stroke-frame)), which isn’t on the list. ${IN_SPACES}`,
      `{ padding: min(var(--space-near), 2vw) } has min(var(--space-near), 2vw), which isn’t on the list. ${IN_SPACES}`,
    ]);
  });

  it('can’t be a sum that brings back a number between the values', async () => {
    expect(
      await wrongWith(
        'padding: calc(5 * var(--space-hair))',
        'gap: calc(var(--space-hair) * 7)',
        'border-radius: calc(1 * var(--corner-mark))',
      ),
    ).toEqual([
      `{ padding: calc(5 * var(--space-hair)) } has calc(5 * var(--space-hair)), which isn’t on the list. ${IN_SPACES}`,
      `{ gap: calc(var(--space-hair) * 7) } has calc(var(--space-hair) * 7), which isn’t on the list. ${IN_SPACES}`,
      `{ border-radius: calc(1 * var(--corner-mark)) } has calc(1 * var(--corner-mark)), which isn’t on the list. ${IN_CORNERS}`,
    ]);
  });

  it('can’t hide in a value to fall back on, or in another function', async () => {
    expect(
      await wrongWith(
        'border: var(--stroke-frame, 5px) solid var(--line)',
        'outline: round(1.4px, 1px) solid var(--path)',
        'transition: transform var(--time-quick, 3s) var(--ease)',
        'color: var(--ink, var(--space-near))',
      ),
    ).toEqual([
      `{ border: var(--stroke-frame, 5px) solid var(--line) } has var(--stroke-frame, 5px), which isn’t on the list. ${IN_LINES}`,
      `{ outline: round(1.4px, 1px) solid var(--path) } has round(1.4px, 1px), which isn’t on the list. ${IN_LINES}`,
      `{ transition: transform var(--time-quick, 3s) var(--ease) } has var(--time-quick, 3s), which isn’t on the list. ${IN_TIMES}`,
      `{ color: var(--ink, var(--space-near)) } has var(--ink, var(--space-near)), which isn’t on the list. ${IN_COLORS}`,
    ]);
  });

  it('can’t miss the width of a frame, or have a color in its place', async () => {
    expect(
      await wrongWith(
        'border: solid var(--line)',
        'outline: dashed var(--path)',
        'border: solid var(--line); border-width: 0 var(--stroke-frame)',
        'stroke-width: var(--wire)',
      ),
    ).toEqual([
      `{ border: solid var(--line) } has no width. ${IN_LINES}`,
      `{ outline: dashed var(--path) } has no width. ${IN_LINES}`,
      `{ stroke-width: var(--wire) } has var(--wire), which isn’t on the list. ${IN_LINES}`,
    ]);
  });

  it('are each known to the check by what they are', async () => {
    const list =
      ':root { --text-note: 11px; --text-note-line: 14px; --layer-map: 2; --ink: #111; }';

    expect(namesTheCheckDoesNotKnow(styles)).toEqual([]);
    expect(namesTheCheckDoesNotKnow(await declarationsIn(LIST, list))).toEqual([
      '--text-note is a text size without a size for code inside it. Give it one in CODE_INSIDE of packages/web/test/helpers/listed-values.ts.',
      '--layer-map would count as a color. Say in NO_COLOR of packages/web/test/helpers/listed-values.ts that it is none.',
    ]);
  });

  it('are free where they come from the content', async () => {
    expect(
      await wrongWith('width: 130px; max-width: 62ch', 'flex: 1 1 320px', 'inset: 0 -6px'),
    ).toEqual([]);
  });

  it('can’t stand in a property that the check doesn’t know', async () => {
    expect(await wrongWith('scroll-margin: var(--space-near)', '--gap: 3px')).toEqual([
      '{ scroll-margin: var(--space-near) }: the check doesn’t know scroll-margin. Say in packages/web/test/helpers/listed-values.ts which list it belongs to.',
      '{ --gap: 3px }: the check doesn’t know --gap. Say in packages/web/test/helpers/listed-values.ts which list it belongs to.',
    ]);
  });

  it('have an exception for one value in one place only', async () => {
    const css =
      '.visually-hidden { margin: -1px }\n.visually-hidden { margin: -2px }\n.card { margin: -1px }\n';

    expect(valuesOnNoList(await declarationsIn('map/card.css', css))).toEqual([
      `packages/web/src/map/card.css:2 .visually-hidden { margin: -2px } has -2px, which isn’t on the list. ${IN_SPACES}`,
      `packages/web/src/map/card.css:3 .card { margin: -1px } has -1px, which isn’t on the list. ${IN_SPACES}`,
    ]);
  });

  it('have no exception that isn’t needed any more', () => {
    expect(exceptionsWithoutUse(styles)).toEqual([]);
    expect(
      exceptionsWithoutUse(styles.filter(({ selector }) => selector !== '.visually-hidden')),
    ).toEqual([
      'No style has .visually-hidden { margin: -1px } any more. Take the exception out of packages/web/test/helpers/listed-values.ts.',
    ]);
  });
});

describe('the light on a pick, whose values are on no list', () => {
  const STYLES = 'map/pick/moving-light.module.css';
  const COMPONENT = 'map/pick/moving-light.tsx';

  const RULES = [
    '.glow { mask: var(--light-mask) }',
    '.glow::before { filter: blur(var(--light-blur)) }',
    ".glow[data-on='box']::before { border-radius: calc(var(--corner-box) + var(--light-out)) }",
    ".glow[data-on='card']::before { border-radius: calc(var(--corner-control) + var(--light-out)) }",
    '.line { stroke-width: var(--light-width) }',
    '.dash { stroke-dasharray: var(--light-dash) }',
    '.frame { mask: var(--light-mask) }',
  ];

  const HANDED = [
    "'--light-mask': BAND_MASK",
    "'--light-color': COLORS.bandOnGlow",
    "'--light-room': inPixels(BAND.room)",
    "'--light-out': inPixels(BAND.out)",
    "'--light-blur': inPixels(BAND.blur)",
    "'--light-color': colorOnLine(line.color)",
    "'--light-width': `var(--stroke-${line.width})`",
    "'--light-dash': `${String(dash)} ${String(length + DASHES[0])}`",
    "'--light-mask': mask",
    "'--light-color': lightColor",
  ];

  const givenBy = (handed: string): string => `const A = <p style={{ ${handed} }} />;`;

  it.each(RULES)('has its own style in its own file alone: %s', async (rule) => {
    const inItsFile = await declarationsIn(STYLES, rule);
    const elsewhere = await declarationsIn('map/pick/glow.module.css', rule);

    expect(valuesOnNoList(inItsFile)).toEqual([]);
    expect(valuesOnNoList(elsewhere)).toEqual([
      expect.stringContaining(`packages/web/src/map/pick/glow.module.css:1 ${rule}`),
    ]);
  });

  it('has no other mask, blur, corner, width or dash in its own file', async () => {
    const others = [
      '.glow { mask: none }',
      '.line { mask: var(--light-mask) }',
      '.glow::before { filter: blur(var(--light-out)) }',
      ".glow[data-on='box']::before { border-radius: calc(var(--corner-box) + var(--light-room)) }",
      '.line { stroke-width: var(--light-out) }',
      '.dash { stroke-dasharray: 90 470 }',
    ];
    const read = await Promise.all(others.map((rule) => declarationsIn(STYLES, rule)));

    expect(read.map((each) => valuesOnNoList(each).length)).toEqual(others.map(() => 1));
  });

  it.each(HANDED)('hands a name to its styles in its own file alone: %s', (handed) => {
    expect(looksOfComponents({ [COMPONENT]: givenBy(handed) })).toEqual([]);
    expect(looksOfComponents({ 'map/pick/glow.tsx': givenBy(handed) })).toEqual([
      expect.stringContaining(
        `packages/web/src/map/pick/glow.tsx:1 ${handed} gives a component a look of its own.`,
      ),
    ]);
  });

  it('can’t hand another value to its styles', () => {
    expect(looksOfComponents({ [COMPONENT]: givenBy("'--light-color': COLORS.band") })).toEqual([
      expect.stringContaining("'--light-color': COLORS.band gives a component a look of its own."),
    ]);
  });
});

describe('a line that stands out, whose widths are on no list', () => {
  const STYLES = 'map/pick/pointed-line.module.css';

  const RULES = [
    '.band { stroke-width: 14 }',
    "[data-is-tiny='true'] .band { stroke-width: 22 }",
    '.sides { stroke-width: calc(var(--line-width) + 2 * var(--space-hair) + 2 * var(--stroke-strong)) }',
    '.gap { stroke-width: calc(var(--line-width) + 2 * var(--space-hair)) }',
  ];

  it.each(RULES)('has its own style in its own file alone: %s', async (rule) => {
    expect(valuesOnNoList(await declarationsIn(STYLES, rule))).toEqual([]);
    expect(valuesOnNoList(await declarationsIn('map/pick/glow.module.css', rule))).toHaveLength(1);
  });

  it('has no other width in its own file', async () => {
    const others = ['.band { stroke-width: 22 }', '.gap { stroke-width: 14 }'];
    const read = await Promise.all(others.map((rule) => declarationsIn(STYLES, rule)));

    expect(read.map((each) => valuesOnNoList(each).length)).toEqual([1, 1]);
  });

  it('is as wide as the area to press', () => {
    const widthsOf = (selectors: readonly string[]): (string | undefined)[] =>
      selectors.map(
        (selector) =>
          styles.find((style) => style.selector === selector && style.property === 'stroke-width')
            ?.value,
      );

    expect(widthsOf(['.band', "[data-is-tiny='true'] .band"])).toEqual(
      widthsOf([
        '.pressable-line',
        ".map-view[data-is-tiny='true'] .lines-to-press .pressable-line",
      ]),
    );
  });
});

describe('the looks of the components', () => {
  const IN_A_STYLE =
    'A look belongs in a style, with a name of packages/web/src/ui/values.css; a size that the code counts with is in packages/web/src/ui/values.ts. docs/designs/design-system.md says what each value is for.';

  it('come from the styles, but for the exceptions', () => {
    expect(Object.keys(pageCode())).toContain('map/card.tsx');
    expect(looksOfComponents(pageCode())).toEqual([]);
  });

  it('can’t be set in a component', () => {
    const code = [
      "const A = <p style={{ width, height: 20, color: 'red' }} />;",
      'const B = <p style={{ ...given, padding }} />;',
      'const C = <p style={styleOfCard} />;',
      "const D = <p style={{ '--space-near': '9px' } as CSSProperties} />;",
      'const E = <path d={line} strokeWidth={2} fill="none" />;',
      'const F = <p style={{ width: `calc(${digits}ch + 14px)` }} />;',
      "const G = { transition: '120ms', words: 'Zoom to 100%' };",
    ].join('\n');

    expect(looksOfComponents({ 'map/card.tsx': code })).toEqual([
      `packages/web/src/map/card.tsx:1 color: 'red' gives a component a look of its own. ${IN_A_STYLE}`,
      `packages/web/src/map/card.tsx:2 ...given gives a component a look of its own. ${IN_A_STYLE}`,
      `packages/web/src/map/card.tsx:2 padding gives a component a look of its own. ${IN_A_STYLE}`,
      `packages/web/src/map/card.tsx:3 styleOfCard is a style that isn’t written out there. ${IN_A_STYLE}`,
      `packages/web/src/map/card.tsx:4 '--space-near': '9px' gives a component a look of its own. ${IN_A_STYLE}`,
      `packages/web/src/map/card.tsx:4 '9px' has a plain size. ${IN_A_STYLE}`,
      `packages/web/src/map/card.tsx:5 strokeWidth={2} gives a drawing a look of its own. ${IN_A_STYLE}`,
      `packages/web/src/map/card.tsx:5 fill="none" gives a drawing a look of its own. ${IN_A_STYLE}`,
      `packages/web/src/map/card.tsx:6 \`calc(\${digits}ch + 14px)\` has a plain size. ${IN_A_STYLE}`,
      `packages/web/src/map/card.tsx:7 '120ms' has a plain size. ${IN_A_STYLE}`,
    ]);
  });

  it('have no exception that isn’t needed any more', () => {
    const { 'map/circle-button.tsx': _, ...others } = pageCode();

    expect(componentExceptionsWithoutUse(pageCode())).toEqual([]);
    expect(componentExceptionsWithoutUse(others)).toEqual([
      'packages/web/src/map/circle-button.tsx has no paddingTop: ROW_HEIGHTS[RowKind.warning] in a style any more. Take the exception out of packages/web/test/helpers/component-looks.ts.',
    ]);
  });
});

describe('the blue frame of what shows links', () => {
  it('is one rule for a press, the focus and a pick', () => {
    const outlines = styles.filter(
      ({ file, property }) => file === 'ui/frame.module.css' && property === 'outline',
    );
    const selectors = outlines.map(({ selector }) => selector.split(/, (?!\.card\))/));

    expect(selectors).toEqual([
      [
        ":is(.box, .card)[data-shows-links='true'][data-is-picked='true']",
        ":is(.box, .card)[data-shows-links='true']:focus",
        ".card[data-shows-links='true']:active",
        ".box[data-shows-links='true']:has([data-picks-box]:focus)",
        ".box[data-shows-links='true']:has([data-picks-box]:active)",
      ],
    ]);
  });

  it('isn’t joined by the frame that the page draws outside of all other cards', () => {
    const selectors = styles
      .filter(({ file, property }) => file === 'app/styles.css' && property === 'outline')
      .flatMap(({ selector }) => selector.split(', '))
      .filter((selector) => selector.startsWith('button[data-kind]'));

    expect(selectors).toEqual(["button[data-kind]:not([data-shows-links='true']):focus"]);
  });
});

describe('what is drawn over a thing that shows links', () => {
  const FRAME = 'ui/frame.module.css';
  const LINE_END = 'map/pick/line-end.module.css';
  const LAYER = ":is(.box, .card)[data-shows-links='true']::after";
  const PICK = ":is(.box, .card)[data-shows-links='true'][data-is-picked='true']";
  const KEYBOARD = ":is(.box, .card)[data-shows-links='true']:focus-visible::after";
  const given = (inFile: string, selector: string, property: string): string[] =>
    styles
      .filter(
        (style) =>
          style.file === inFile &&
          style.property === property &&
          style.selector.split(/, (?!\.card\))/).includes(selector),
      )
      .map(({ value }) => value);

  it.each([
    ['the frame of a state', FRAME, LAYER, 'border', 'var(--width) var(--dashes) var(--edge)'],
    ['how strong that is', FRAME, LAYER, 'opacity', 'var(--strength)'],
    ['where that is', FRAME, LAYER, 'inset', 'calc(-1 * var(--stroke-frame))'],
    ['the blue frame, inside', FRAME, PICK, 'outline-offset', 'calc(-1 * var(--stroke-strong))'],
    [
      'the line of the keyboard',
      FRAME,
      KEYBOARD,
      'border',
      'var(--stroke-frame) solid var(--path)',
    ],
    ['an end in its color', LINE_END, '.end', 'background', 'var(--lit)'],
    [
      'a softer end',
      LINE_END,
      "[data-is-further='true'] > .end",
      'opacity',
      'var(--strength-further)',
    ],
  ])('has %s', (_, ...[inFile, selector, property, value]) => {
    expect(given(inFile, selector, property)).toEqual([value]);
  });

  it('has a dot at the right and an arrowhead at the left, beyond a wider stripe too', () => {
    const [dot, arrowhead] = ['dot', 'arrowhead'].map((end) => `.end[data-line-end='${end}']`);
    const outside = (border: string): string => `calc(var(--icon-arrow) / -2 - var(${border}))`;

    expect(given(LINE_END, dot ?? '', 'right')).toEqual([outside('--stroke-frame')]);
    expect(given(LINE_END, arrowhead ?? '', 'left')).toEqual([outside('--stroke-frame')]);
    expect(given(LINE_END, `[aria-current='true'] > ${arrowhead ?? ''}`, 'left')).toEqual([
      outside('--stroke-stripe'),
    ]);
  });
});
