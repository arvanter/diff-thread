// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import {
  colorExceptionsWithoutUse,
  colorsInTheWrongJob,
  colorsThatCannotBeMeasured,
} from './helpers/color-jobs.js';
import { declarationsIn, pageStyles, type StyleDeclaration } from './helpers/page-styles.js';

const FOR_WORDS =
  'packages/web/src/ui/values.css has these: --ink, --mute, --path, --out, --both, --circle, --risk, --add, --del, and --bg where the same rule fills the ground with --ink, --mute or --path.';
const FOR_LINES =
  'packages/web/src/ui/values.css has these: --ink, --mute, --path, --out, --both, --circle, --risk, --add, --del, --wire, --line.';
const FOR_GROUNDS = 'packages/web/src/ui/values.css has all of its colors.';
const FOR_STRENGTHS =
  'packages/web/src/ui/values.css has these: --strength-further, --strength-faint, --strength-glow, --strength-glow-near, and 0 and 1 need no name.';

let styles: StyleDeclaration[];

beforeAll(async () => {
  styles = await pageStyles();
}, 120_000);

async function wrongIn(css: string): Promise<string[]> {
  return colorsInTheWrongJob([...styles, ...(await declarationsIn('map/card.css', css))]);
}

describe('a color of the page', () => {
  it('does only what it was measured for', () => {
    expect(colorsInTheWrongJob(styles)).toEqual([]);
  });

  it('can’t be written out, as a number, a word or a mix', async () => {
    const css =
      '.card {\n  color: #fff;\n  background: linear-gradient(white, var(--card));\n  border: 1px solid rgb(0 0 0);\n  outline-color: Color-Mix(in srgb, var(--ink) 50%, transparent);\n  color: initial;\n}\n';

    expect(await wrongIn(css)).toEqual([
      `packages/web/src/map/card.css:2 has #fff for words. For them ${FOR_WORDS}`,
      `packages/web/src/map/card.css:3 has white for a ground. For it ${FOR_GROUNDS}`,
      `packages/web/src/map/card.css:4 has rgb() for a frame or a line. For them ${FOR_LINES}`,
      `packages/web/src/map/card.css:5 has Color-Mix() for a frame or a line. For them ${FOR_LINES}`,
      `packages/web/src/map/card.css:6 has initial for words. For them ${FOR_WORDS}`,
    ]);
  });

  it('can’t give words a color that only lines or grounds have', async () => {
    const css =
      '.card {\n  color: var(--line);\n  color: var(--wire);\n  color: var(--path-bg);\n  color: var(--in);\n}\n';

    expect(await wrongIn(css)).toEqual([
      `packages/web/src/map/card.css:2 has --line for words. For them ${FOR_WORDS}`,
      `packages/web/src/map/card.css:3 has --wire for words. For them ${FOR_WORDS}`,
      `packages/web/src/map/card.css:4 has --path-bg for words. For them ${FOR_WORDS}`,
    ]);
  });

  it('is that of the page for words only where the same rule fills the ground', async () => {
    const css =
      '.on {\n  background: var(--ink);\n  color: var(--bg);\n}\n\n.off {\n  background: var(--lane);\n  color: var(--bg);\n}\n\n.none {\n  color: var(--bg);\n}\n';

    expect(await wrongIn(css)).toEqual([
      `packages/web/src/map/card.css:8 has --bg for words. For them ${FOR_WORDS}`,
      `packages/web/src/map/card.css:12 has --bg for words. For them ${FOR_WORDS}`,
    ]);
  });

  it('can’t give a frame or a line the color of a ground, but for the ring in the frame of a circle', async () => {
    const css =
      '.card {\n  border-color: var(--lane);\n  box-shadow: 0 0 0 2px var(--in-bg);\n  stroke: var(--bg);\n  --lit: var(--card);\n  --frame: 0 0 0 2px var(--lane), 0 0 0 4px var(--lit);\n}\n';

    expect(await wrongIn(css)).toEqual([
      `packages/web/src/map/card.css:2 has --lane for a frame or a line. For them ${FOR_LINES}`,
      `packages/web/src/map/card.css:3 has --in-bg for a frame or a line. For them ${FOR_LINES}`,
      `packages/web/src/map/card.css:4 has --bg for a frame or a line. For them ${FOR_LINES}`,
      `packages/web/src/map/card.css:5 has --card for a frame or a line. For them ${FOR_LINES}`,
    ]);
  });

  it('can’t have a job that no color was measured for', async () => {
    const css =
      '.card {\n  accent-color: var(--ink);\n  filter: drop-shadow(0 0 2px black);\n  all: unset;\n}\n';

    expect(await wrongIn(css)).toEqual([
      'packages/web/src/map/card.css:2 has --ink for accent-color. No color was measured for that.',
      'packages/web/src/map/card.css:3 has black for filter. No color was measured for that.',
    ]);
  });

  it('is one of the reader’s system only in high contrast', async () => {
    const css =
      '.card {\n  color: GrayText;\n}\n\n@media (forced-colors: active) {\n  .card {\n    color: GrayText;\n    background: white;\n  }\n}\n';

    expect(await wrongIn(css)).toEqual([
      `packages/web/src/map/card.css:2 has GrayText for words. For them ${FOR_WORDS}`,
      `packages/web/src/map/card.css:8 has white for a ground. For it ${FOR_GROUNDS}`,
    ]);
  });

  it('has a strength with a name', async () => {
    const css =
      '.card {\n  opacity: 0.5;\n  stroke-opacity: 40%;\n  opacity: var(--space-near);\n  opacity: 1;\n  opacity: var(--strength-faint);\n}\n';

    expect(await wrongIn(css)).toEqual([
      `packages/web/src/map/card.css:2 has 0.5 for a strength. For it ${FOR_STRENGTHS}`,
      `packages/web/src/map/card.css:3 has 40% for a strength. For it ${FOR_STRENGTHS}`,
      `packages/web/src/map/card.css:4 has var(--space-near) for a strength. For it ${FOR_STRENGTHS}`,
    ]);
  });
});

describe('the gap between a line and its focus', () => {
  const FILE = 'map/pick/pointed-line.module.css';
  const GAP = '.gap {\n  stroke: var(--bg);\n}\n';

  const wrongWith = async (file: string, css: string): Promise<string[]> =>
    colorsInTheWrongJob([
      ...styles.filter((style) => style.file !== FILE),
      ...(await declarationsIn(file, css)),
    ]);

  it('has the color of the ground in its own rule alone', async () => {
    const wrong = `:2 has --bg for a frame or a line. For them ${FOR_LINES}`;

    expect(await wrongWith(FILE, GAP)).toEqual([]);
    expect(await wrongWith('map/card.css', GAP)).toEqual([`packages/web/src/map/card.css${wrong}`]);
    expect(await wrongWith(FILE, GAP.replace('gap', 'band'))).toEqual([
      `packages/web/src/${FILE}${wrong}`,
    ]);
  });

  it('has no other ground as its color', async () => {
    expect(await wrongWith(FILE, GAP.replace('--bg', '--lane'))).toEqual([
      `packages/web/src/${FILE}:2 has --lane for a frame or a line. For them ${FOR_LINES}`,
    ]);
  });

  it('is an exception only for as long as the rule is there', () => {
    expect(colorExceptionsWithoutUse(styles)).toEqual([]);
    expect(colorExceptionsWithoutUse(styles.filter(({ file }) => file !== FILE))).toEqual([
      `packages/web/src/${FILE} has no .gap { stroke: var(--bg) } any more. Take the exception out of packages/web/test/helpers/color-jobs.ts.`,
    ]);
  });
});

describe('a color of the list', () => {
  it('is written as six digits, or points to one that is', () => {
    expect(colorsThatCannotBeMeasured(styles)).toEqual([]);
  });

  it('can’t be written in another way, because it would never be measured', async () => {
    const css =
      ':root {\n  --brand: rgb(43 80 200);\n  --soft: color-mix(in srgb, var(--ink) 40%, white);\n  --ink: #16202a80;\n  --wire: gray;\n  --in: var(--path);\n  --text-label: 13px;\n}\n';
    const list = await declarationsIn('ui/values.css', css);
    const inHighContrast = await declarationsIn(
      'ui/values.css',
      '@media (forced-colors: active) {\n  :root {\n    --ink: CanvasText;\n  }\n}\n',
    );

    expect(colorsThatCannotBeMeasured([...list, ...inHighContrast])).toEqual([
      'packages/web/src/ui/values.css:2 has rgb(43 80 200) for --brand. Only a color like #16202a can be measured.',
      'packages/web/src/ui/values.css:3 has color-mix(in srgb, var(--ink) 40%, white) for --soft. Only a color like #16202a can be measured.',
      'packages/web/src/ui/values.css:4 has #16202a80 for --ink. Only a color like #16202a can be measured.',
      'packages/web/src/ui/values.css:5 has gray for --wire. Only a color like #16202a can be measured.',
    ]);
  });
});
