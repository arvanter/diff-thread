import { beforeAll, describe, expect, it } from 'vitest';
import {
  foundByStyle,
  keptByTheBuild,
  namesOfStyles,
  testCode,
  withoutUse,
} from './helpers/finders.js';
import {
  type StyleDeclaration,
  declarationsIn,
  filesNamed,
  pageStyles,
} from './helpers/page-styles.js';
import type { StyleNames } from './helpers/style-names.js';

const code = testCode();
let declarations: StyleDeclaration[];
let styles: Set<string>;

beforeAll(async () => {
  declarations = await pageStyles();
  styles = namesOfStyles(declarations);
}, 120_000);

const NONE: StyleNames = { ofOnePlace: [], allowed: [], filesAboutStyles: [], asked: [] };
const MADE_UP = new Set(['made-up', 'thought-up']);
const FILE = 'packages/web/test/map/made-up.test.tsx';

const ADVICE =
  'Find a part by its role, its name, its words or a data attribute: packages/web/test/helpers/parts.ts has those that the page shares.';

function foundIn(text: string, names = NONE): string[] {
  return foundByStyle({ code: { [FILE]: text }, styles: MADE_UP }, names);
}

describe('the tests', () => {
  it('find no part of the page by the name of its style, but for those on the list', () => {
    expect(foundByStyle({ code, styles })).toEqual([]);
  });

  it('are read in both packages, with their helpers', () => {
    expect(Object.keys(code)).toEqual(
      expect.arrayContaining([
        'packages/web/test/finders.test.ts',
        'packages/web/test/map/map-section.test.tsx',
        'packages/web/test/helpers/map-page.tsx',
        'packages/cli/test/e2e/view-map.e2e.ts',
        'packages/cli/test/e2e/helpers/open-change.ts',
      ]),
    );
  });

  it('need every name and file on the list', () => {
    expect(withoutUse({ code, styles })).toEqual([]);
  });

  it('can’t look for a style in a test of the page, in a browser test or in a helper', () => {
    const planted = {
      [FILE]: "import { it } from 'vitest';\n\nmap.querySelectorAll('.made-up');\n",
      'packages/cli/test/e2e/made-up.e2e.ts': "page.locator('nav, .made-up:focus');\n",
      'packages/cli/test/e2e/helpers/made-up.ts': "\nexport const PART = '.made-up';\n",
    };

    expect(foundByStyle({ code: planted, styles: MADE_UP }, NONE)).toEqual([
      `${FILE}:3 looks for the style “made-up”. ${ADVICE}`,
      `packages/cli/test/e2e/made-up.e2e.ts:1 looks for the style “made-up”. ${ADVICE}`,
      `packages/cli/test/e2e/helpers/made-up.ts:2 looks for the style “made-up”. ${ADVICE}`,
    ]);
  });

  it('can’t hide it behind a tag, in a list, between other parts or in an attribute', () => {
    const planted = [
      "const PART = 'span.made-up';",
      "const PART = 'h2, a > button.made-up';",
      'const PART = `${BOX} .made-up:not(${CARD})`;',
      'const PART = `${BOX}, .made-up`;',
      "const PART = ':not(.made-up)';",
      "const PART = '[data-open].made-up';",
      "const PART = '.other.made-up';",
      `const PART = '[class~="made-up"]';`,
      `const PART = '[class*="_made-up_"]';`,
      "const PART = 'button.other.more.made-up';",
      "const PART = '[data-open].other.made-up';",
      "const PART = 'header.made-up';",
      "const PART = '#root.made-up';",
      "const PART = 'button:focus.made-up';",
      "page.locator('css=.made-up');",
      "card.classList.contains('made-up');",
      "map.getElementsByClassName('other made-up');",
      "await expect(card).toHaveClass('made-up');",
    ];

    expect(planted.map((text) => foundIn(text).length)).toEqual(planted.map(() => 1));
  });

  it('can’t ask which styles something has', () => {
    const planted = [
      'cards.map((card) => card.className);',
      'cards.map(({ className }) => className);',
      'await expect(card).toHaveClass(/made/);',
      "card.getAttribute('class');",
      "await expect(card).toHaveAttribute('class', /made/);",
    ];

    expect(planted.flatMap((text) => foundIn(text))).toEqual(
      ['className', 'className', 'toHaveClass', 'getAttribute', 'toHaveAttribute'].map(
        (asks) => `${FILE}:1 asks for styles with ${asks}. ${ADVICE}`,
      ),
    );
    expect(foundIn('cards.map(({ className: styles }) => styles);')).toHaveLength(1);
    expect(foundIn('const styles = [...card.classList];')).toHaveLength(1);
    expect(foundIn("await expect(card).toHaveClass('');")).toHaveLength(1);
    expect(foundIn("page.getAttribute('[data-open]', 'class');")).toHaveLength(1);
  });

  it('are told the line where it stands', () => {
    const planted = [
      "await expect(\n  card,\n).toHaveClass('made-up');",
      "one(\n  two,\n  '.made-up',\n);",
    ];

    expect(planted.flatMap((text) => foundIn(text)).map((each) => each.split(' ')[0])).toEqual([
      `${FILE}:3`,
      `${FILE}:3`,
    ]);
  });

  it('can have the same words in the name of a file, in code and in a sentence', () => {
    const planted = [
      "import { x } from './made-up.js';",
      "const PATH = 'src/file.made-up';",
      "const CODE = 'this.made-up(x);';",
      "const CODE = 'one.two.made-up';",
      "const WORDS = 'It is made-up.';",
      "screen.getByText('made-up');",
      "const CODE = 'A.made-up';",
      "const OTHER = '.not-a-style';",
      'const page = <p className="made-up" />;',
    ];

    expect(planted.flatMap((text) => foundIn(text))).toEqual([]);
  });

  it('can find what is on the list, or starts as a name on it, and nothing more', () => {
    const names: StyleNames = {
      ...NONE,
      ofOnePlace: ['made-up'],
      allowed: [{ name: 'thought-*', why: 'It is only for this test.' }],
      asked: [{ file: FILE, asks: 'className', why: 'It is only for this test.' }],
    };

    expect(foundIn("map.querySelector('.made-up, .thought-up');", names)).toEqual([]);
    expect(foundIn('card.className;', names)).toEqual([]);
    expect(foundIn("card.getAttribute('class');", names)).toHaveLength(1);
    expect(foundIn("map.querySelector('.made-up, .thought-up');")).toHaveLength(2);
    expect(
      foundIn("map.querySelector('.made-up');", { ...NONE, ofOnePlace: ['made'] }),
    ).toHaveLength(1);
  });

  it('can have files about the styles, which are named on the list', () => {
    const text = "const STYLES = '.made-up { color: red }';";
    const names = { ...NONE, filesAboutStyles: [{ file: FILE, why: 'It is made up.' }] };

    expect(foundIn(text)).toHaveLength(1);
    expect(foundIn(text, names)).toEqual([]);
  });

  it('can’t leave anything on the list that they don’t need any more', () => {
    const names: StyleNames = {
      ofOnePlace: ['made-up', 'gone'],
      allowed: [
        { name: 'thought-*', why: 'It is only for this test.' },
        { name: 'forgotten-*', why: 'It is only for this test.' },
      ],
      filesAboutStyles: [{ file: 'packages/web/test/gone.test.ts', why: 'It is made up.' }],
      asked: [{ file: FILE, asks: 'className', why: 'It is only for this test.' }],
    };
    const planted = { [FILE]: "map.querySelector('.made-up, .thought-up');" };

    expect(withoutUse({ code: planted, styles: MADE_UP }, names)).toEqual(
      ['gone', 'forgotten-*', 'packages/web/test/gone.test.ts', `className in ${FILE}`].map(
        (entry) =>
          `No test needs ${entry} any more. Take it out of packages/web/test/helpers/style-names.ts.`,
      ),
    );
  });

  it('can’t leave a name on the list that a module of its own has taken over', async () => {
    const css = '.made-up { margin: 0 }';
    const inModule = await declarationsIn('ui/made-up.module.css', css);
    const planted = { [FILE]: "map.querySelector('.made-up');" };
    const names = { ...NONE, ofOnePlace: ['made-up'] };

    expect(keptByTheBuild(inModule)).toEqual(new Set());
    expect(keptByTheBuild(await declarationsIn('app/made-up.css', css))).toEqual(
      new Set(['made-up']),
    );
    expect(withoutUse({ code: planted, styles: MADE_UP }, names)).toEqual([]);
    expect(withoutUse({ code: planted, styles: keptByTheBuild(inModule) }, names)).toHaveLength(1);
    expect(withoutUse({ code, styles: keptByTheBuild(declarations) })).toEqual([]);
  });

  it('can’t leave a file on the list that names no style of the page, but can one that the build renames', () => {
    const names = { ...NONE, filesAboutStyles: [{ file: FILE, why: 'It is made up.' }] };
    const neededWith = (text: string): boolean =>
      withoutUse({ code: { [FILE]: text }, styles: MADE_UP }, names).length === 0;

    expect(neededWith("const STYLES = '.made-up { color: red }';")).toBe(true);
    expect(neededWith("const STYLES = '.sample { color: red }';")).toBe(true);
    expect(neededWith('card.className;')).toBe(true);
    expect(neededWith("const STYLES = '.not-a-style { color: red }';")).toBe(false);
  });

  it('know the names in every style file, also where one stands inside another', async () => {
    const css = '.made-up:has(.thought-up) > a.other { margin: 0 }\n';

    expect([...namesOfStyles(await declarationsIn('ui/made-up.module.css', css))].sort()).toEqual([
      'made-up',
      'other',
      'thought-up',
    ]);
    expect(styles.size).toBeGreaterThan(100);
    expect([...new Set(declarations.map(({ file }) => file))]).toEqual(filesNamed('.css'));
  });
});
