import ts from 'typescript';
import { beforeAll, describe, expect, it } from 'vitest';
import { attributesNotGiven } from './helpers/given-attributes.js';
import { styleExceptionsWithoutUse, wrongStyleNames } from './helpers/given-styles.js';
import {
  type StyleDeclaration,
  declarationsIn,
  pageCode,
  pageStyles,
} from './helpers/page-styles.js';
import { sourceOf } from './helpers/source-of.js';
import type { StyleExceptions } from './helpers/style-names.js';

const code = pageCode();
let styles: StyleDeclaration[];

beforeAll(async () => {
  styles = await pageStyles();
}, 120_000);

const NONE: StyleExceptions = {
  ofLibraries: [],
  withoutStyle: [],
  putTogether: [],
  fromOutside: [],
};
const WHY = 'It is only for this test.';
const MODULE = 'ui/made-up.module.css';
const COMPONENT = 'ui/made-up.tsx';
const IMPORT = "import styles from './made-up.module.css';\n";
const ALL_STYLES = 'app/styles.css';

/** Each name in the styles gets a rule of its own, on a line of its own. */
async function stylesOf(files: Record<string, readonly string[]>): Promise<StyleDeclaration[]> {
  const read = Object.entries(files).map(([file, names]) =>
    declarationsIn(file, names.map((name) => `.${name} { margin: 0 }\n`).join('')),
  );

  return (await Promise.all(read)).flat();
}

async function wrongIn(
  planted: Record<string, string>,
  names: Record<string, readonly string[]>,
  exceptions = NONE,
): Promise<string[]> {
  return wrongStyleNames({ code: planted, styles: await stylesOf(names) }, exceptions);
}

describe('the styles of the whole page', () => {
  it('are imported before the components, so that of two equal rules the component’s counts', () => {
    const imported = sourceOf('main.tsx', code['main.tsx'] ?? '')
      .statements.filter(ts.isImportDeclaration)
      .map(({ moduleSpecifier }) => moduleSpecifier.getText().slice(1, -1))
      .filter((file) => file.startsWith('.'));

    expect(imported.slice(0, 2)).toEqual(['./ui/values.css', './app/styles.css']);
    expect(imported.slice(2)).toContain('./app/app.js');
  });
});

describe('the names of the styles', () => {
  it('are each on the page, and each one on the page has its style', () => {
    expect(wrongStyleNames({ code, styles })).toEqual([]);
  });

  it('need every exception', () => {
    expect(styleExceptionsWithoutUse({ code, styles })).toEqual([]);
  });

  it('can’t be mistyped by the component beside a module', async () => {
    const text = `${IMPORT}export const MadeUp = () => (\n  <p className={styles.made}>\n    <b className={styles['up-there']} />\n    <i className={styles.maed} />\n  </p>\n);\n`;

    const other = 'ui/other.module.css';
    const names = { [MODULE]: ['made', 'up-there'], [other]: ['maed'] };

    expect((await wrongIn({ [COMPONENT]: text }, names))[0]).toBe(
      `packages/web/src/${COMPONENT}:5 takes the style “maed”, which packages/web/src/${MODULE} doesn’t have.`,
    );
  });

  it('can’t be left behind in a module', async () => {
    const text = `${IMPORT}const MADE_UP = <p className={styles.made} />;\n`;
    const names = { [MODULE]: ['made', 'left-behind'] };

    expect(await wrongIn({ [COMPONENT]: text }, names)).toEqual([
      `packages/web/src/${MODULE}:2 has the style “left-behind”, which packages/web/src/${COMPONENT} doesn’t take. Take the rule out.`,
    ]);
    expect(await wrongIn({}, { [MODULE]: ['made'] })).toHaveLength(1);
  });

  it('can’t be left behind in the styles of the whole page, also when they look like one that is put together', async () => {
    const text =
      'const MADE_UP = [\n  <p className={`label-row ${kind}-row`} />,\n  <p className={`lines-${kind}`} />,\n];\n';
    const names = ['label-row', 'made-row', 'use-row', 'lines-made', 'lines-added', 'gone'];
    const exceptions = {
      ...NONE,
      putTogether: [
        { file: COMPONENT, names: ['made-row', 'lines-made'], why: WHY },
        { file: 'ui/other.tsx', names: ['use-row', 'lines-added'], why: WHY },
      ],
    };

    expect(await wrongIn({ [COMPONENT]: text }, { [ALL_STYLES]: names }, exceptions)).toEqual(
      ['3 has the style “use-row”', '5 has the style “lines-added”', '6 has the style “gone”'].map(
        (what) =>
          `packages/web/src/${ALL_STYLES}:${what}, which no component gives. Take the rule out.`,
      ),
    );
  });

  it('can’t be given when no style has them', async () => {
    const text = 'const MADE_UP = (\n  <p className="made maed" />\n);\n';
    const names = { [ALL_STYLES]: ['made'], [MODULE]: ['maed'] };

    expect(await wrongIn({ 'map/other.tsx': text }, names)).toEqual([
      'packages/web/src/map/other.tsx:2 gives the style “maed”, which no style of the whole page has.',
      `packages/web/src/${MODULE}:1 has the style “maed”, which packages/web/src/${COMPONENT} doesn’t take. Take the rule out.`,
    ]);
  });

  it('can’t come from the module of another component, in any way', async () => {
    const own = `${IMPORT}const MADE_UP = <p className={styles.made} />;\n`;
    const planted = {
      [COMPONENT]: `${own}export { default } from './made-up.module.css';\n`,
      'ui/other.tsx': `${IMPORT}const OTHER = <p className={styles.made} />;\n`,
      'map/made-up.tsx': "\nimport styles from '../ui/made-up.module.css';\n",
      'map/more.ts': "export { default } from '../ui/made-up.module.css';\n",
      'map/later.ts': "const later = import('../ui/made-up.module.css');\n",
    };

    expect(await wrongIn(planted, { [MODULE]: ['made'] })).toEqual(
      [
        `${COMPONENT}:3`,
        'ui/other.tsx:1',
        'map/made-up.tsx:2',
        'map/more.ts:1',
        'map/later.ts:1',
      ].map(
        (place) =>
          `packages/web/src/${place} uses packages/web/src/${MODULE}. Only packages/web/src/${COMPONENT} may, and only for itself.`,
      ),
    );
  });

  it('can’t be worked out while the page runs', async () => {
    const planted = [
      'styles[kind]',
      '`${styles.made}`',
      'names.made',
      'isMade ? look : styles.made',
      "['made'].join(' ')",
      '`made-${kind}`',
      'nameOf(styles)',
    ];
    const wrong = await Promise.all(
      planted.map((name) =>
        wrongIn(
          { [COMPONENT]: `${IMPORT}const MADE_UP = [\n  <p className={${name}} />,\n];\n` },
          { [MODULE]: name.includes('styles.made') ? ['made'] : [] },
        ),
      ),
    );

    expect(wrong.map(([first]) => first?.split(' ')[0])).toEqual(
      planted.map(() => `packages/web/src/${COMPONENT}:3`),
    );
    expect(wrong[0]).toEqual([
      `packages/web/src/${COMPONENT}:3 doesn’t write out the name of a style: styles[kind].`,
    ]);
  });

  it('can’t be worked out as a whole where a part of one may be', async () => {
    const names = { [ALL_STYLES]: ['label-row', 'made-row', 'maderow'] };
    const exceptions = {
      ...NONE,
      putTogether: [{ file: COMPONENT, names: ['made-row', 'maderow'], why: WHY }],
    };
    const wrongWith = (name: string): Promise<string[]> =>
      wrongIn(
        { [COMPONENT]: `const MADE_UP = <p className={\`label-row ${name}\`} />;\n` },
        names,
        exceptions,
      );

    expect((await wrongWith('${kind}'))[0]).toBe(
      `packages/web/src/${COMPONENT}:1 doesn’t write out the name of a style: “…” in \`label-row \${kind}\`.`,
    );
    expect((await wrongWith('mader${kind}erow'))[0]).toContain('“mader…erow”');
  });

  it('can’t come from outside of a component', async () => {
    const planted = [
      'interface MadeUpProps {\n  className?: string;\n}\n',
      "const MadeUp = ({ className = 'made' }) => null;\n",
      'const MadeUp = (props) => <p className={props.className} />;\n',
      'const MadeUp = ({ className }) => <p {...{ className }} />;\n',
      "element.classList.add('made');\n",
    ];
    const names = { [ALL_STYLES]: ['made'], [MODULE]: [] };
    const wrong = await Promise.all(planted.map((text) => wrongIn({ [COMPONENT]: text }, names)));

    expect(wrong.map((each) => each.some((one) => one.includes('doesn’t write out')))).toEqual(
      planted.map(() => true),
    );
    expect(
      await wrongIn({ [COMPONENT]: planted[1] ?? '' }, names, {
        ...NONE,
        fromOutside: [{ file: COMPONENT, why: WHY }],
      }),
    ).toEqual([]);
  });

  it('can’t be given to a component, but for one that is on the list', async () => {
    const text =
      'import { Other } from \'../ui/other.js\';\nconst MADE_UP = <Other className="made" />;\n';
    const names = { [ALL_STYLES]: ['made'] };

    expect(await wrongIn({ 'map/made-up.tsx': text }, names)).toEqual([
      'packages/web/src/map/made-up.tsx:2 gives a style to a component: <Other className="made">.',
    ]);
    expect(
      await wrongIn({ 'map/made-up.tsx': text }, names, {
        ...NONE,
        fromOutside: [{ file: 'ui/other.tsx', why: WHY }],
      }),
    ).toEqual([]);
  });

  it('can’t be used to find a part in the page’s own code once they are in a module', async () => {
    const planted = {
      [COMPONENT]: `${IMPORT}const MADE_UP = <p className={styles.made} />;\n`,
      'code/place.ts': "\nconst PLACE = 'li, .other > .made';\n",
    };

    expect(await wrongIn(planted, { [MODULE]: ['made'] })).toEqual([
      `packages/web/src/code/place.ts:2 looks for the style “made” of packages/web/src/${MODULE}, which has another name in the built page.`,
    ]);
  });

  it('stand in every rule of a module, or it would count for the whole page', async () => {
    const text = `${IMPORT}const MADE_UP = <p className={styles.made} />;\n`;
    const css = [
      '.made, :is(.made, b) > a, .made:not(b, i) { margin: 0 }',
      'summary::before, .made::before { margin: 0 }',
      '@keyframes made-up { from { margin: 0 } 50% { margin: 0 } }',
    ].join('\n');
    const planted = { code: { [COMPONENT]: text }, styles: await declarationsIn(MODULE, css) };

    expect(wrongStyleNames(planted, NONE)).toEqual([
      `packages/web/src/${MODULE}:2 has a rule for “summary::before”, which counts for the whole page. Name a style of the module in it.`,
    ]);
  });

  it('are imported last, so that those of what holds a component count over its own', async () => {
    const use = 'const MADE_UP = <p className={styles.made} />;\n';
    const other = "import {\n  other,\n} from './other.js';\n";
    const names = { [MODULE]: ['made'] };

    expect(await wrongIn({ [COMPONENT]: `${IMPORT}${other}${use}` }, names)).toEqual([
      `packages/web/src/${COMPONENT}:1 imports its styles before other files. Import them last.`,
    ]);
    expect(await wrongIn({ [COMPONENT]: `${other}${IMPORT}${use}` }, names)).toEqual([]);
  });

  it('are read however the code is written', async () => {
    const planted = {
      'map/one.tsx': "const ONE = <p {...{ 'className': 'maed' }} />;\n",
      'map/two.ts': 'const two = import(`../ui/made-up.module.css`);\n',
      'map/three.ts': "import text from '../ui/made-up.module.css?inline';\n",
    };
    const wrong = await wrongIn(planted, { [ALL_STYLES]: [] });

    expect(wrong.map((one) => one.split(' ')[0])).toEqual(
      ['one.tsx', 'two.ts', 'three.ts'].map((file) => `packages/web/src/map/${file}:1`),
    );
  });

  it('can’t stand in a rule inside another one, which no check of the styles reads', async () => {
    const css = '.made {\n  margin: 0;\n\n  &:hover {\n    margin: 1px;\n  }\n}\n';

    await expect(declarationsIn(MODULE, css)).rejects.toThrow(
      `packages/web/src/${MODULE}:5 stands in a rule inside another one. Write that rule out below it.`,
    );
  });

  it('can be chosen between two that are written out, and stand in an object', async () => {
    const text = [
      IMPORT,
      "const ONE = <p className={isMade ? 'made up' : 'other'} />;",
      'const TWO = <p className={isMade ? undefined : (styles.own)} />;',
      "const THREE = <p {...(isMade ? { id: 'id', className: 'spread' } : {})} />;",
      'const FOUR = <p className={`written out`} />;',
    ].join('\n');
    const names = {
      [ALL_STYLES]: ['made', 'up', 'other', 'spread', 'written', 'out'],
      [MODULE]: ['own'],
    };

    expect(await wrongIn({ [COMPONENT]: text }, names)).toEqual([]);
  });

  it('can be those of a library, or have no style, when they are on the list', async () => {
    const text = 'const MADE_UP = <p className="made" />;\n';
    const exceptions = {
      ...NONE,
      ofLibraries: [{ name: 'library', why: WHY }],
      withoutStyle: [{ name: 'made', why: WHY }],
    };
    const names = { [ALL_STYLES]: ['library'] };

    expect(await wrongIn({ [COMPONENT]: text }, names)).toHaveLength(2);
    expect(await wrongIn({ [COMPONENT]: text }, names, exceptions)).toEqual([]);
  });

  it('can’t leave an exception on the list that nothing needs any more', async () => {
    const text = 'const MADE_UP = <p className={`made made-${kind}`} />;\n';
    const exceptions = {
      ofLibraries: ['made', 'library'].map((name) => ({ name, why: WHY })),
      withoutStyle: ['made', 'made-up', 'gone'].map((name) => ({ name, why: WHY })),
      putTogether: [
        { file: COMPONENT, names: ['made-up', 'other-up'], why: WHY },
        { file: 'map/gone.tsx', names: ['made-other'], why: WHY },
      ],
      fromOutside: [{ file: COMPONENT, why: WHY }],
    };
    const page = {
      code: { [COMPONENT]: text },
      styles: await stylesOf({ [ALL_STYLES]: ['made'] }),
    };

    expect(styleExceptionsWithoutUse(page, exceptions)).toEqual(
      [
        ...['made', 'library', 'made', 'gone'],
        ...[`other-up in ${COMPONENT}`, 'made-other in map/gone.tsx', COMPONENT],
      ].map(
        (entry) =>
          `No style needs the exception for ${entry} any more. Take it out of packages/web/test/helpers/style-names.ts.`,
      ),
    );
  });
});

describe('the attributes in the styles', () => {
  it('are each given on the page, with that value', () => {
    expect(attributesNotGiven({ code, styles })).toEqual([]);
  });

  it('can’t be mistyped, and neither can a value', async () => {
    const text =
      "const MADE_UP = <p data-kind={isMade ? 'made' : 'up'} {...{ 'aria-pressed': isMade }} />;\n";
    const css = [
      ".made[data-kind='made'][aria-pressed='true'] { margin: 0; padding: 0 }",
      ".made[data-kind='maed'] { margin: 0; padding: 0 }",
      '.made:not([aria-presed]) { margin: 0 }',
      '.made[data-is-made] { margin: 0 }',
      ".other[data-kind='maed'] { margin: 0 }",
    ].join('\n');
    const planted = { code: { [COMPONENT]: text }, styles: await declarationsIn(MODULE, css) };

    expect(attributesNotGiven(planted)).toEqual(
      [
        "2 asks for [data-kind='maed']",
        '3 asks for [aria-presed]',
        '4 asks for [data-is-made]',
      ].map((what) => `packages/web/src/${MODULE}:${what}, which no component gives.`),
    );
  });
});
