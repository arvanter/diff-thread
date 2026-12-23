import { ts } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { lineOf, positionAtOffset, textLineStarts } from '../src/pipeline/line-span.js';

function sourceFile(text: string): ts.SourceFile {
  return ts.createSourceFile('sample.ts', text, ts.ScriptTarget.Latest, true);
}

describe('lineOf', () => {
  it('counts lines the way git does, breaking only at \\n', () => {
    const file = sourceFile('// one still one\r\n/* two\r */\nexport function three() {}\n');
    const position = file.text.indexOf('export');

    expect(lineOf(file, position)).toBe(3);
  });

  it.each([
    ['U+2028', ' '],
    ['U+2029', ' '],
  ])('does not break a line at %s', (_name, separator) => {
    const file = sourceFile(`// one${separator}still one\nexport function two() {}\n`);
    const position = file.text.indexOf('export');

    expect(lineOf(file, position)).toBe(2);
  });

  it('gives line 1 for the start of the file', () => {
    expect(lineOf(sourceFile('const a = 1;\n'), 0)).toBe(1);
  });

  it('gives the line of a position at the very end of the file', () => {
    const file = sourceFile('a\nb\n');

    expect(lineOf(file, file.text.length)).toBe(3);
  });
});

describe('textLineStarts and positionAtOffset', () => {
  it('count lines in a text at \\n only, so a lone \\r and U+2028 stay on the line', () => {
    const text = 'a\r\nb\rc\u2028d\ne';
    const starts = textLineStarts(text);

    const at = (needle: string): string => {
      const { line, column } = positionAtOffset(starts, text.indexOf(needle));

      return `${String(line)}:${String(column)}`;
    };

    expect(starts).toEqual([0, 3, 9]);
    expect([at('a'), at('b'), at('c'), at('d'), at('e')]).toEqual([
      '1:0',
      '2:0',
      '2:2',
      '2:4',
      '3:0',
    ]);
    expect(positionAtOffset(starts, text.length)).toEqual({ line: 3, column: 1 });
  });
});
