import { ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { literalOffsets } from '../src/pipeline/literal-offsets.js';

function literalIn(text: string): { literal: ts.StringLiteralLike; file: ts.SourceFile } {
  const file = ts.createSourceFile('src/card.ts', text, ts.ScriptTarget.Latest, true);
  let found: ts.StringLiteralLike | undefined;

  const visit = (node: ts.Node): void => {
    if (found === undefined && ts.isStringLiteralLike(node)) {
      found = node;
    }

    ts.forEachChild(node, visit);
  };

  visit(file);

  if (found === undefined) {
    throw new Error('no string literal in the text');
  }

  return { literal: found, file };
}

function sourceAt(text: string): string[] {
  const { literal, file } = literalIn(text);

  return literalOffsets(literal, file).map((offset) => text.slice(offset, offset + 2));
}

describe('literalOffsets', () => {
  it('maps every offset of a quoted literal’s value to the source, the closing quote last', () => {
    expect(sourceAt("const t = 'ab';")).toEqual(['ab', "b'", "';"]);
    expect(sourceAt("const t = 'a\u2028b';")).toEqual(['a\u2028', '\u2028b', "b'", "';"]);
  });

  it('stops at the first backslash, which is the last offset mapped', () => {
    expect(sourceAt("const t = 'a\\'b';")).toEqual(['a\\', "\\'"]);
  });

  it('joins a `\\r\\n` in a backtick literal into one value character, and keeps a lone `\\r` as one', () => {
    expect(sourceAt('const t = `a\r\nb\rc`;')).toEqual(['a\r', '\r\n', 'b\r', '\rc', 'c`', '`;']);
  });

  it('maps nothing in a literal with no closing quote', () => {
    expect(sourceAt("const t = 'ab")).toEqual([]);
    expect(sourceAt('const t = `ab')).toEqual([]);
    expect(sourceAt("const t = 'a\nb';")).toEqual([]);
  });
});
