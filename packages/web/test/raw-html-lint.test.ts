import { beforeAll, describe, expect, it } from 'vitest';
import { PAGE_FILES, pageLint } from './helpers/page-lint.js';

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

describe.each(PAGE_FILES)('raw HTML lint, in %s', (file) => {
  let ruleHits: (code: string) => number;

  beforeAll(async () => {
    ruleHits = await pageLint(file, 'no-restricted-syntax');
  }, 120_000);

  it('reports every way of rendering raw HTML', () => {
    expect(BANNED.filter((code) => ruleHits(code) === 0)).toEqual([]);
  });

  it('does not report code shown as text', () => {
    expect(SHOWN_AS_TEXT.filter((code) => ruleHits(code) > 0)).toEqual([]);
  });
});
