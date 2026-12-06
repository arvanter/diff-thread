import { describe, expect, it } from 'vitest';
import { ts } from 'ts-morph';
import { fileTokens, ownTokens, type OwnToken } from '../src/pipeline/own-tokens.js';
import { indexSymbols } from '../src/pipeline/symbol-index.js';

function ownTokensOf(text: string, name: string): OwnToken[] {
  const file = ts.createSourceFile('/repo/f.tsx', text, ts.ScriptTarget.Latest, true);
  const entries = indexSymbols(file);
  const entry = entries.find((candidate) => candidate.qualifiedName === name);

  if (entry === undefined) {
    throw new Error(`no symbol ${name}`);
  }

  return ownTokens(fileTokens(file), entry, entries);
}

function tokensOf(text: string, name: string): string[] {
  return ownTokensOf(text, name).map((token) => token.text);
}

function sameTokens(before: string, after: string, name: string): boolean {
  return JSON.stringify(ownTokensOf(before, name)) === JSON.stringify(ownTokensOf(after, name));
}

describe('ownTokens', () => {
  it('lists the leaf tokens and comments of a declaration', () => {
    expect(
      tokensOf('/** Doc   here. */\nfunction f() {\n  return `a ${b}`; // why\n}', 'f'),
    ).toEqual([
      '/** Doc here. */',
      'function',
      'f',
      '(',
      ')',
      '{',
      'return',
      '`a ${',
      'b',
      '}`',
      ';',
      '// why',
      '}',
    ]);
  });

  it('treat re-indenting, re-wrapping and line endings as formatting', () => {
    const base = 'function f(a: number, b: number) {\n  return a + b;\n}';

    expect(
      sameTokens(base, 'function f(a: number, b: number) {\n      return a + b;\n}', 'f'),
    ).toBe(true);
    expect(
      sameTokens(base, 'function f(\n  a: number,\n  b: number\n) {\n  return a +\n    b;\n}', 'f'),
    ).toBe(true);
    expect(sameTokens(base, base.replace(/\n/g, '\r\n'), 'f')).toBe(true);
  });

  it('treat whitespace inside a template literal or JSX text as a real change', () => {
    expect(sameTokens('const t = `a b`;', 'const t = `a  b`;', 't')).toBe(false);
    expect(sameTokens('const v = <p>a b</p>;', 'const v = <p>a  b</p>;', 'v')).toBe(false);
  });

  it('treat a multi-line template literal converted from CRLF to LF as formatting', () => {
    expect(sameTokens('const t = `a\r\nb`;\r\n', 'const t = `a\nb`;\n', 't')).toBe(true);
  });

  it('treat comment edits as real changes, but not re-spacing inside a comment', () => {
    const base = 'function f() {\n  // keep  this\n  go();\n}';

    expect(sameTokens(base, base.replace('keep  this', 'drop this'), 'f')).toBe(false);
    expect(sameTokens(base, base.replace('keep  this', 'keep this'), 'f')).toBe(true);
  });

  it('treat quotes, semicolons and trailing commas as real changes', () => {
    expect(sameTokens("const s = 'x';", 'const s = "x";', 's')).toBe(false);
    expect(sameTokens('const s = 1', 'const s = 1;', 's')).toBe(false);
    expect(sameTokens('const s = [1, 2];', 'const s = [1, 2,];', 's')).toBe(false);
  });

  it('leave nested symbols out of their container', () => {
    const base = 'class C {\n  m() {\n    return 1;\n  }\n}';
    const head = base.replace('return 1;', 'return 2;');

    expect(sameTokens(base, head, 'C')).toBe(true);
    expect(sameTokens(base, head, 'C.m')).toBe(false);
  });

  it('see a one-line class gaining extends as a change to the class', () => {
    expect(sameTokens('class C { m() {} }', 'class C extends B { m() {} }', 'C')).toBe(false);
  });

  it('give the module symbol the tokens of its loose statements only', () => {
    const base = "import { a } from './a';\ngo();\nfunction f() {}";

    expect(tokensOf(base, '<module>')).toEqual(['go', '(', ')', ';']);
  });

  it('collect the tokens of a very deeply nested expression without overflowing the stack', () => {
    const depth = 50_000;
    const text = `export const x = ${'1 + '.repeat(depth)}1;`;

    expect(tokensOf(text, 'x')).toHaveLength(depth * 2 + 6);
  });
});
