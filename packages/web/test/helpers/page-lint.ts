import { readdirSync } from 'node:fs';
import path from 'node:path';
import { ESLint, Linter } from 'eslint';
import tseslint from 'typescript-eslint';

export const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');
const PAGE = 'packages/web/src';

export const MADE_UP = 'made-up.tsx';

const eslint = new ESLint({ cwd: REPO_ROOT });

function foldersIn(folder: string): string[] {
  return readdirSync(path.join(REPO_ROOT, folder), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => `${folder}/${name}`)
    .flatMap((inside) => [inside, ...foldersIn(inside)]);
}

/** The files that work out places and lines, with a made-up one for the folder that has only such. */
export const FILES_FOR_PLACES = [
  `${PAGE}/map/boxes/${MADE_UP}`,
  `${PAGE}/map/fit-text.ts`,
  `${PAGE}/map/layout.ts`,
  `${PAGE}/map/movement/curve.ts`,
  `${PAGE}/map/movement/pieces.ts`,
  `${PAGE}/map/pick/line-words.ts`,
  ...['card-links', 'file-groups', 'group-links', 'links-past', 'placed-code'].map(
    (name) => `${PAGE}/model/${name}.ts`,
  ),
];

/** One for each folder of the page and for each file with rules of its own. */
export const PAGE_FILES = [
  ...new Set([
    ...[PAGE, ...foldersIn(PAGE)].map((folder) => `${folder}/${MADE_UP}`),
    ...FILES_FOR_PLACES,
  ]),
];

/** The rules as they are set for a file, which doesn't have to be there. */
export async function rulesFor(file: string): Promise<NonNullable<Linter.Config['rules']>> {
  const config = (await eslint.calculateConfigForFile(file)) as Linter.Config;

  return config.rules ?? {};
}

/** Counts how often `rules`, as they are set for that file, report a piece of code. */
export async function pageLint(
  file: string,
  ...rules: string[]
): Promise<(code: string) => number> {
  const set = await rulesFor(file);
  const entries = Object.fromEntries(rules.map((rule) => [rule, set[rule] ?? 'off']));

  return (code) => {
    const messages = new Linter({ configType: 'flat' }).verify(
      code,
      [
        {
          files: ['**/*.tsx'],
          languageOptions: {
            parser: tseslint.parser,
            parserOptions: { ecmaFeatures: { jsx: true } },
          },
          rules: entries,
        },
      ],
      'page.tsx',
    );
    const otherProblems = messages.filter(
      ({ ruleId }) => ruleId === null || !rules.includes(ruleId),
    );

    if (otherProblems.length > 0) {
      throw new Error(`${code}: ${otherProblems.map((message) => message.message).join('; ')}`);
    }

    return messages.length;
  };
}
