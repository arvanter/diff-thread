import path from 'node:path';
import { ESLint, Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const RULE = 'no-restricted-syntax';
const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');
const PAGE_FILE = 'packages/web/src/page.tsx';

let rule: Linter.RuleEntry = 'off';

beforeAll(async () => {
  const eslint = new ESLint({ cwd: REPO_ROOT });
  const config = (await eslint.calculateConfigForFile(PAGE_FILE)) as Linter.Config;

  rule = config.rules?.[RULE] ?? 'off';
}, 120_000);

function ruleHits(code: string): number {
  const messages = new Linter({ configType: 'flat' }).verify(
    code,
    [
      {
        files: ['**/*.tsx'],
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
        rules: { [RULE]: rule },
      },
    ],
    'page.tsx',
  );

  const otherProblems = messages.filter((message) => message.ruleId !== RULE);

  if (otherProblems.length > 0) {
    throw new Error(`${code}: ${otherProblems.map((message) => message.message).join('; ')}`);
  }

  return messages.length;
}

const BANNED = [
  'const a = <div dangerouslySetInnerHTML={{ __html: code }} />;',
  'const a = <div {...{ dangerouslySetInnerHTML: { __html: code } }} />;',
  "const a = <div {...{ 'dangerouslySetInnerHTML': { __html: code } }} />;",
  'el.innerHTML = code;',
  "el['innerHTML'] = code;",
  'el[`innerHTML`] = code;',
  'const { innerHTML } = el;',
  'Object.assign(el, { innerHTML: code });',
  "Object.assign(el, { 'outerHTML': code });",
  'el.outerHTML = code;',
  "el.insertAdjacentHTML('beforeend', code);",
  'el.setHTMLUnsafe(code);',
  'Document.parseHTMLUnsafe(code);',
  'document.createRange().createContextualFragment(code);',
  'const a = <iframe srcDoc={code} />;',
  'frame.srcdoc = code;',
  "new DOMParser().parseFromString(code, 'text/html');",
  'document.write(code);',
  'document.writeln(code);',
  'window.document.write(code);',
  "document['write'](code);",
  "frame.setAttribute('srcdoc', code);",
  "Reflect.set(el, 'innerHTML', code);",
  "Object.defineProperty(el, 'innerHTML', { value: code });",
  'Object.assign(el, { [`innerHTML`]: code });',
  "document.execCommand('insertHTML', false, code);",
  'el.ownerDocument.write(code);',
  'frame.contentDocument.writeln(code);',
  'const { write } = document;',
];

const SHOWN_AS_TEXT = [
  'const a = <pre><code>{code}</code></pre>;',
  'el.textContent = code;',
  "const a = <p>{'el.innerHTML = x; document.write(x)'}</p>;",
  'const a = <p>innerHTML and document.write shown as words</p>;',
  "const a = <code title={'dangerouslySetInnerHTML'}>{code}</code>;",
  'log.write(code);',
  "el.setAttribute('title', code);",
  "document.execCommand('insertText', false, code);",
];

describe('raw HTML lint in packages/web', () => {
  it('reports every way of rendering raw HTML', () => {
    expect(BANNED.filter((code) => ruleHits(code) === 0)).toEqual([]);
  });

  it('does not report code shown as text', () => {
    expect(SHOWN_AS_TEXT.filter((code) => ruleHits(code) > 0)).toEqual([]);
  });
});
