import path from 'node:path';
import { ESLint, Linter } from 'eslint';
import tseslint from 'typescript-eslint';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');
const PAGE_FILE = 'packages/web/src/page.tsx';

/** Counts how often `rules`, as they are set for the page's own files, report a piece of code. */
export async function pageLint(...rules: string[]): Promise<(code: string) => number> {
  const eslint = new ESLint({ cwd: REPO_ROOT });
  const config = (await eslint.calculateConfigForFile(PAGE_FILE)) as Linter.Config;
  const entries = Object.fromEntries(rules.map((rule) => [rule, config.rules?.[rule] ?? 'off']));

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
