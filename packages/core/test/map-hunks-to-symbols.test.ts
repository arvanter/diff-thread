import { describe, expect, it } from 'vitest';
import { mapHunksToSymbols, type MapHunksToSymbolsResult } from '../src/pipeline/index.js';
import type { DiffHunk, SymbolChange } from '../src/types/index.js';
import { inMemoryChange, type InMemoryChange } from './helpers/in-memory-change.js';

function run(change: InMemoryChange): Promise<MapHunksToSymbolsResult> {
  return mapHunksToSymbols(inMemoryChange(change));
}

function brief(changes: SymbolChange[]): string[] {
  return changes.map(
    (change) =>
      `${change.symbol.filePath}#${change.symbol.qualifiedName} ${change.kind} ${change.change}`,
  );
}

function changedLines(hunks: DiffHunk[]): string[] {
  return hunks.flatMap((hunk) => hunk.lines.filter((line) => !line.startsWith(' ')));
}

describe('mapHunksToSymbols in memory', () => {
  it('classifies a body change as modified', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export function f() {\n  return 1;\n}\n' },
      head: { 'src/a.ts': 'export function f() {\n  return 2;\n}\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#f function modified']);
    expect(result.changes[0]?.symbol.repoId).toBe('repo');
    expect(result.changes[0]?.hunks).toHaveLength(1);
    expect(result.formattingOnly).toEqual([]);
    expect(result.unattributedHunks).toEqual([]);
  });

  it('sets a re-indented, re-wrapped symbol aside as formatting-only', async () => {
    const result = await run({
      base: {
        'src/a.ts':
          'export function f(a: number, b: number) {\n  return a + b;\n}\n\nexport function g() {\n  return 1;\n}\n',
      },
      head: {
        'src/a.ts':
          'export function f(\n  a: number,\n  b: number\n) {\n    return a + b;\n}\n\nexport function g() {\n  return 2;\n}\n',
      },
    });

    expect(brief(result.formattingOnly)).toEqual(['src/a.ts#f function modified']);
    expect(brief(result.changes)).toEqual(['src/a.ts#g function modified']);
  });

  it('keeps a shared line out of formatting-only when a symbol touching it really changed', async () => {
    const base = 'function f() {\n  return 1;\n}  function g() {\n  return 1;\n}\n';
    const real = await run({
      base: { 'src/a.ts': base },
      head: { 'src/a.ts': base.replace('}  function g() {', '}  function g(x = 1) {') },
    });
    const spacing = await run({
      base: { 'src/a.ts': base },
      head: { 'src/a.ts': base.replace('}  function g() {', '} function g() {') },
    });

    expect(brief(real.changes)).toEqual([
      'src/a.ts#<module> module modified',
      'src/a.ts#g function signature-changed',
    ]);
    expect(real.formattingOnly).toEqual([]);
    expect(brief(spacing.formattingOnly)).toEqual(['src/a.ts#<module> module modified']);
    expect(spacing.changes).toEqual([]);
  });

  it('never calls moving a loose statement past a declaration formatting-only', async () => {
    const result = await run({
      base: { 'src/a.ts': 'const app = express();\napp.listen(3000);\n' },
      head: { 'src/a.ts': 'app.listen(3000);\nconst app = express();\n' },
    });
    const between = await run({
      base: { 'src/a.ts': 'setup();\nconst app = express();\napp.listen(3000);\n' },
      head: { 'src/a.ts': 'setup();\napp.listen(3000);\nconst app = express();\n' },
    });

    expect(result.formattingOnly).toEqual([]);
    expect(result.changes).not.toEqual([]);
    expect(between.formattingOnly).toEqual([]);
  });

  it('never calls a line break that moves an inserted semicolon formatting-only', async () => {
    const returned = await run({
      base: { 'src/a.ts': 'export function f(x: number) {\n  return x;\n}\n' },
      head: { 'src/a.ts': 'export function f(x: number) {\n  return\n  x;\n}\n' },
    });
    const incremented = await run({
      base: { 'src/a.ts': 'let a = 0;\nlet b = 0;\nexport function f() {\n  a++\n  b\n}\n' },
      head: { 'src/a.ts': 'let a = 0;\nlet b = 0;\nexport function f() {\n  a\n  ++b\n}\n' },
    });

    expect(returned.formattingOnly).toEqual([]);
    expect(brief(returned.changes)).toEqual(['src/a.ts#f function modified']);
    expect(incremented.formattingOnly).toEqual([]);
    expect(brief(incremented.changes)).toEqual(['src/a.ts#f function modified']);
  });

  it('never calls swapping two class members formatting-only', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export class C {\n  a = 1;\n  b = this.a + 1;\n}\n' },
      head: { 'src/a.ts': 'export class C {\n  b = this.a + 1;\n  a = 1;\n}\n' },
    });

    expect(result.formattingOnly).toEqual([]);
    expect(result.changes).not.toEqual([]);
  });

  it('classifies CRLF and LF versions of the same content as formatting-only', async () => {
    const text = 'export function f() {\n  return `a\nb`;\n}\n';
    const result = await run({
      base: { 'src/a.ts': text.replace(/\n/g, '\r\n') },
      head: { 'src/a.ts': text },
    });

    expect(brief(result.formattingOnly)).toEqual(['src/a.ts#f function modified']);
    expect(result.changes).toEqual([]);
  });

  it('classifies a parameter change as signature-changed, with both signatures', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export function f(a: number) {\n  return a;\n}\n' },
      head: { 'src/a.ts': 'export function f(a: string) {\n  return a;\n}\n' },
    });

    expect(result.changes).toMatchObject([
      {
        change: 'signature-changed',
        signatureBefore: 'export function f(a: number);',
        signatureAfter: 'export function f(a: string);',
      },
    ]);
  });

  it('carries the signature of a modified, added or removed symbol', async () => {
    const result = await run({
      base: {
        'src/a.ts': 'export function f(): number {\n  return 1;\n}\nexport const gone = 1;\n',
      },
      head: { 'src/a.ts': 'export function f(): number {\n  return 2;\n}\nexport let born = 1;\n' },
    });

    expect(result.changes).toMatchObject([
      { symbol: { qualifiedName: 'born' }, change: 'added', signatureAfter: 'export let born;' },
      {
        symbol: { qualifiedName: 'f' },
        change: 'modified',
        signature: 'export function f(): number;',
      },
      {
        symbol: { qualifiedName: 'gone' },
        change: 'removed',
        signatureBefore: 'export const gone;',
      },
    ]);
  });

  it('classifies a symbol only in head as added and one only in base as removed', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export function old() {\n  return 1;\n}\n' },
      head: { 'src/a.ts': 'export function fresh() {\n  return 1;\n}\n' },
    });

    expect(brief(result.changes)).toEqual([
      'src/a.ts#fresh function added',
      'src/a.ts#old function removed',
    ]);
  });

  it('looks a symbol up on both sides when only one side has changed lines in it', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export function f() {\n  go();\n}\n' },
      head: { 'src/a.ts': 'export function f() {\n  go();\n  again();\n}\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#f function modified']);
  });

  it('slices a hunk spanning two symbols so each changed line lands once', async () => {
    const result = await run({
      base: { 'src/a.ts': 'function f() {\n  return 1;\n}\nfunction g() {\n  return 1;\n}\n' },
      head: { 'src/a.ts': 'function f() {\n  return 2;\n}\nfunction g() {\n  return 2;\n}\n' },
    });

    expect(brief(result.changes)).toEqual([
      'src/a.ts#f function modified',
      'src/a.ts#g function modified',
    ]);
    expect(result.changes.map((change) => changedLines(change.hunks))).toEqual([
      ['-  return 1;', '+  return 2;'],
      ['-  return 1;', '+  return 2;'],
    ]);
  });

  it('reports import wiring as outside declarations and non-program files as not in the project', async () => {
    const result = await run({
      base: { 'src/a.ts': "import { x } from './x';\nexport const a = x;\n", 'README.md': 'old\n' },
      head: {
        'src/a.ts': "import { y as x } from './x';\nexport const a = x;\n",
        'README.md': 'new\n',
      },
      outsideProject: ['README.md'],
    });

    expect(result.changes).toEqual([]);
    expect(
      result.unattributedHunks.map((entry) => [
        entry.hunk.filePath,
        entry.reason,
        changedLines([entry.hunk]),
      ]),
    ).toEqual([
      ['README.md', 'not-in-project', ['-old', '+new']],
      [
        'src/a.ts',
        'outside-declarations',
        ["-import { x } from './x';", "+import { y as x } from './x';"],
      ],
    ]);
  });

  it('names a renamed file by its head path and records the base path', async () => {
    const result = await run({
      base: { 'src/old.ts': 'export function f() {\n  return 1;\n}\n' },
      head: { 'src/new.ts': 'export function f() {\n  return 2;\n}\n' },
      renames: { 'src/old.ts': 'src/new.ts' },
    });

    expect(result.changes).toMatchObject([
      {
        symbol: { filePath: 'src/new.ts', qualifiedName: 'f' },
        change: 'modified',
        oldFilePath: 'src/old.ts',
      },
    ]);
  });

  it('names a deleted file by its base path, with no old path', async () => {
    const result = await run({
      base: { 'src/gone.ts': 'export function bye() {}\n' },
      head: { 'src/born.ts': 'export function hi() {}\n' },
    });

    expect(brief(result.changes)).toEqual([
      'src/born.ts#hi function added',
      'src/gone.ts#bye function removed',
    ]);
    expect(result.changes.some((change) => 'oldFilePath' in change)).toBe(false);
  });

  it('attributes a change inside an `export =` expression to `export=`', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export = function handler() {\n  return 1;\n};\n' },
      head: { 'src/a.ts': 'export = function handler() {\n  return 2;\n};\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#export= function modified']);
    expect(result.unattributedHunks).toEqual([]);
  });

  it('gives a file its module symbol when its first loose statement is added', async () => {
    const result = await run({
      base: { 'src/main.ts': "import { start } from './start';\n" },
      head: { 'src/main.ts': "import { start } from './start';\nstart();\n" },
    });

    expect(brief(result.changes)).toEqual(['src/main.ts#<module> module added']);
  });

  it('matches a diff path to a program file by exact case, on every platform', async () => {
    const before = 'export function f() {\n  return 1;\n}\n';
    const after = 'export function f() {\n  return 2;\n}\n';
    const { projects } = inMemoryChange({
      base: { 'src/Foo.ts': before },
      head: { 'src/Foo.ts': after },
    });
    const { files } = inMemoryChange({
      base: { 'src/foo.ts': before },
      head: { 'src/foo.ts': after },
    });
    const result = await mapHunksToSymbols({ projects, files });

    expect(result.changes).toEqual([]);
    expect(result.unattributedHunks.map((entry) => entry.reason)).toEqual(['not-in-project']);
  });

  it('orders a delete and an add of the same path by change kind, whatever the input order', async () => {
    const before = 'export function f() {\n  return 1;\n}\n';
    const after = 'export function f() {\n  return 2;\n}\n';
    const { projects } = inMemoryChange({
      base: { 'src/c.ts': before },
      head: { 'src/c.ts': after },
    });
    const deleted = inMemoryChange({ base: { 'src/c.ts': before }, head: {} }).files;
    const added = inMemoryChange({ base: {}, head: { 'src/c.ts': after } }).files;
    const forward = await mapHunksToSymbols({ projects, files: [...deleted, ...added] });
    const backward = await mapHunksToSymbols({ projects, files: [...added, ...deleted] });

    expect(brief(forward.changes)).toEqual([
      'src/c.ts#f function removed',
      'src/c.ts#f function added',
    ]);
    expect(backward).toEqual(forward);
  });

  it('sorts changes by path then name, and unattributed hunks by path then position', async () => {
    const result = await run({
      base: {
        'src/b.ts':
          "import './x';\nexport function z() {\n  return 1;\n}\nexport function y() {\n  return 1;\n}\n",
        'src/a.ts': 'export function q() {\n  return 1;\n}\n',
      },
      head: {
        'src/b.ts':
          "import './w';\nexport function z() {\n  return 2;\n}\nexport function y() {\n  return 2;\n}\n",
        'src/a.ts': 'export function q() {\n  return 2;\n}\n',
      },
    });

    expect(brief(result.changes)).toEqual([
      'src/a.ts#q function modified',
      'src/b.ts#y function modified',
      'src/b.ts#z function modified',
    ]);
    expect(result.unattributedHunks.map((entry) => entry.hunk.filePath)).toEqual(['src/b.ts']);
  });
});

describe('mapHunksToSymbols comments and commas on a symbol line', () => {
  it('owns a line with a trailing comment by the symbol on it', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export const TIMEOUT_MS = 5000; // 5s\n' },
      head: { 'src/a.ts': 'export const TIMEOUT_MS = 10000; // 10s\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#TIMEOUT_MS variable modified']);
    expect(result.formattingOnly).toEqual([]);
  });

  it('owns a class property line with a trailing comment by the property', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export class Foo {\n  size = 10; // px\n}\n' },
      head: { 'src/a.ts': 'export class Foo {\n  size = 12; // px\n}\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#Foo.size property modified']);
  });

  it('owns a line starting with a block comment by the declaration after it', async () => {
    const result = await run({
      base: { 'src/a.ts': '/* istanbul ignore next */ export function f() {\n  return 1;\n}\n' },
      head: { 'src/a.ts': '/* c8 ignore next */ export function f() {\n  return 1;\n}\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#f function modified']);
    expect(result.formattingOnly).toEqual([]);
  });

  it('treats an edit to a trailing comment alone as a real change, not formatting', async () => {
    const result = await run({
      base: { 'src/a.ts': 'const x = 1; // ms\nexport const y = x;\n' },
      head: { 'src/a.ts': 'const x = 1; // seconds\nexport const y = x;\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#x variable modified']);
    expect(result.formattingOnly).toEqual([]);
  });

  it('owns the line of a non-last declarator, comma included, by that declarator', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export const a = 1,\n  b = 2;\n' },
      head: { 'src/a.ts': 'export const a = 3,\n  b = 2;\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#a variable modified']);
  });

  it.each([
    ['a line separator', ' '],
    ['a paragraph separator', ' '],
    ['a lone carriage return', '\r'],
  ])('counts lines as git does with %s in a comment above the change', async (_, breaker) => {
    const text = `// one${breaker}two\nexport function f() {\n  return 1;\n}\nexport function g() {\n  return 1;\n}\n`;
    const result = await run({
      base: { 'src/a.ts': text },
      head: { 'src/a.ts': text.replace('function g()', 'async function g()') },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#g function signature-changed']);
  });

  it('classifies a shared top-level line by whether the file has it on each side', async () => {
    const shared = 'export const A = 1, B = 2;\n';
    const added = await run({ base: {}, head: { 'src/a.ts': shared } });
    const removed = await run({ base: { 'src/a.ts': shared }, head: {} });
    const edited = await run({
      base: { 'src/a.ts': shared },
      head: { 'src/a.ts': shared.replace('B = 2', 'B = 3') },
    });

    expect(brief(added.changes)).toEqual([
      'src/a.ts#<module> module added',
      'src/a.ts#A variable added',
      'src/a.ts#B variable added',
    ]);
    expect(brief(removed.changes)).toEqual([
      'src/a.ts#<module> module removed',
      'src/a.ts#A variable removed',
      'src/a.ts#B variable removed',
    ]);
    expect(brief(edited.changes)).toEqual([
      'src/a.ts#<module> module modified',
      'src/a.ts#B variable modified',
    ]);
  });

  it('reports a keyword change in a multi-declarator statement under every declarator', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export let a = 1,\n  b = 2;\n' },
      head: { 'src/a.ts': 'export var a = 1,\n  b = 2;\n' },
    });

    expect(brief(result.changes)).toEqual([
      'src/a.ts#a variable signature-changed',
      'src/a.ts#b variable signature-changed',
    ]);
  });

  it('owns a non-last declarator line with a trailing comment by that declarator', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export const a = 1, // first\n  b = 2;\n' },
      head: { 'src/a.ts': 'export const a = 3, // first\n  b = 2;\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#a variable modified']);
  });
});

describe('mapHunksToSymbols with changed blank lines', () => {
  const method = (name: string, value: number): string[] => [
    `  ${name}(): number {`,
    `    return ${String(value)};`,
    '  }',
  ];
  const text = (...lines: string[]): string => `${lines.join('\n')}\n`;
  const hasCode = (line: string): boolean => /\S/u.test(line.slice(1));

  function piecesWithoutCode(result: MapHunksToSymbolsResult): string[] {
    return [
      ...[...result.changes, ...result.formattingOnly].flatMap((change) =>
        change.hunks.map((hunk) => ({ name: change.symbol.qualifiedName, hunk })),
      ),
      ...result.unattributedHunks.map(({ hunk, reason }) => ({ name: reason, hunk })),
    ]
      .filter(({ hunk }) => !hunk.lines.some(hasCode))
      .map(({ name, hunk }) => `${name} new ${String(hunk.newStart)}`);
  }

  it('gives an existing class gaining methods at its end or in its middle only the methods', async () => {
    const atEnd = await run({
      base: { 'src/a.ts': text('export class C {', ...method('a', 1), '}') },
      head: {
        'src/a.ts': text(
          'export class C {',
          ...method('a', 1),
          '',
          ...method('b', 2),
          '',
          ...method('c', 3),
          '}',
        ),
      },
    });
    const inMiddle = await run({
      base: { 'src/a.ts': text('export class C {', ...method('a', 1), '', ...method('d', 4), '}') },
      head: {
        'src/a.ts': text(
          'export class C {',
          ...method('a', 1),
          '',
          ...method('b', 2),
          '',
          ...method('c', 3),
          '',
          ...method('d', 4),
          '}',
        ),
      },
    });

    for (const result of [atEnd, inMiddle]) {
      expect(brief(result.changes)).toEqual([
        'src/a.ts#C.b method added',
        'src/a.ts#C.c method added',
      ]);
      expect(result.formattingOnly).toEqual([]);
      expect(result.unattributedHunks).toEqual([]);
    }
  });

  it('shows the blank lines of an added and a removed class with code', async () => {
    const klass = text('export class C {', ...method('a', 1), '', ...method('b', 2), '}');
    const added = await run({
      base: { 'src/a.ts': 'export const z = 1;\n' },
      head: { 'src/a.ts': `export const z = 1;\n\n${klass}` },
    });
    const removed = await run({
      base: { 'src/a.ts': `export const z = 1;\n\n${klass}` },
      head: { 'src/a.ts': 'export const z = 1;\n' },
    });

    expect(brief(added.changes)).toEqual([
      'src/a.ts#C class added',
      'src/a.ts#C.a method added',
      'src/a.ts#C.b method added',
    ]);
    expect(brief(removed.changes)).toEqual([
      'src/a.ts#C class removed',
      'src/a.ts#C.a method removed',
      'src/a.ts#C.b method removed',
    ]);
    expect(piecesWithoutCode(added)).toEqual([]);
    expect(piecesWithoutCode(removed)).toEqual([]);
  });

  it('keeps only its own change for a class that changes and gains methods', async () => {
    const result = await run({
      base: { 'src/a.ts': text('class B {}', 'export class C {', ...method('a', 1), '}') },
      head: {
        'src/a.ts': text(
          'class B {}',
          'export class C extends B {',
          ...method('a', 1),
          '',
          ...method('b', 2),
          '',
          ...method('c', 3),
          '}',
        ),
      },
    });
    const own = result.changes.find((change) => change.symbol.qualifiedName === 'C');

    expect(own?.change).toBe('signature-changed');
    expect(changedLines(own?.hunks ?? [])).toEqual([
      '-export class C {',
      '+export class C extends B {',
    ]);
    expect(piecesWithoutCode(result)).toEqual([]);
  });

  it('shows a blank line added between two unchanged fields with the field above it', async () => {
    const result = await run({
      base: {
        'src/a.ts': text('export class S {', '  a = 1;', '  b = 1;', '  d = 1;', '  o = 1;', '}'),
      },
      head: {
        'src/a.ts': text(
          'export class S {',
          '  a = 2;',
          '  b = 1;',
          '',
          '  d = 1;',
          '  o = 2;',
          '}',
        ),
      },
    });

    expect(brief(result.changes)).toEqual([
      'src/a.ts#S.a property modified',
      'src/a.ts#S.o property modified',
    ]);
    expect(brief(result.formattingOnly)).toEqual(['src/a.ts#S class modified']);
    expect(result.formattingOnly[0]?.hunks.map((hunk) => hunk.lines)).toEqual([['   b = 1;', '+']]);
  });

  it('leaves no outside-declarations piece for top-level functions added or removed', async () => {
    const short = text('export function p() {', '  return 1;', '}');
    const long = text(
      'export function p() {',
      '  return 1;',
      '}',
      '',
      'export function q() {',
      '  return 2;',
      '}',
      '',
      'export function r() {',
      '  return 3;',
      '}',
    );
    const added = await run({ base: { 'src/a.ts': short }, head: { 'src/a.ts': long } });
    const removed = await run({ base: { 'src/a.ts': long }, head: { 'src/a.ts': short } });

    expect(brief(added.changes)).toEqual([
      'src/a.ts#q function added',
      'src/a.ts#r function added',
    ]);
    expect(brief(removed.changes)).toEqual([
      'src/a.ts#q function removed',
      'src/a.ts#r function removed',
    ]);
    expect(added.unattributedHunks).toEqual([]);
    expect(removed.unattributedHunks).toEqual([]);
  });
});

const CHANGED_LINES = 'changed lines';

function places(changes: SymbolChange[]): string[] {
  return changes.map((change) => {
    const place = change.hunks.length === 0 ? `line ${String(change.line)}` : CHANGED_LINES;

    return `${change.symbol.qualifiedName} ${change.change}: ${place}`;
  });
}

function source(lines: string[], newline = '\n'): string {
  return lines.map((line) => `${line}${newline}`).join('');
}

function edit(base: string[], head: string[], newline = '\n'): Promise<MapHunksToSymbolsResult> {
  return run({
    base: { 'src/a.ts': source(base, newline) },
    head: { 'src/a.ts': source(head, newline) },
  });
}

async function placesOf(base: string[], head: string[]): Promise<string[]> {
  return places((await edit(base, head)).changes);
}

function block(name: string, value: number): string[] {
  return [`export function ${name}() {`, `  return ${String(value)};`, '}'];
}

const functionA = block('a', 1);
const functionB = block('b', 2);
const functionC = block('c', 3);

describe('mapHunksToSymbols for symbols with no changed line of their own', () => {
  it.each([
    ['LF', '\n'],
    ['CRLF', '\r\n'],
  ])(
    'reports a function commented out as removed and one commented back in as added (%s)',
    async (_name, newline) => {
      const plain = [...functionA, ...functionB, ...functionC];
      const commented = [...functionA, '/*', ...functionB, '*/', ...functionC];
      const out = await edit(plain, commented, newline);
      const back = await edit(commented, plain, newline);

      expect(places(out.changes)).toEqual(['b removed: line 4']);
      expect(places(back.changes)).toEqual(['b added: line 4']);
      expect(
        changedLines(out.unattributedHunks.map((entry) => entry.hunk)).map((line) => line.trim()),
      ).toEqual(['+/*', '+*/']);
    },
  );

  it('reports every function inside one comment, and every function of a file commented out', async () => {
    expect(
      await placesOf(
        [...functionA, ...functionB, ...functionC],
        ['/*', ...functionA, ...functionB, '*/', ...functionC],
      ),
    ).toEqual(['a removed: line 1', 'b removed: line 4']);
    expect(
      await placesOf([...functionA, ...functionB], ['/*', ...functionA, ...functionB, '*/']),
    ).toEqual(['a removed: line 1', 'b removed: line 4']);
  });

  it('reports a commented-out class with its members, and one commented-out method', async () => {
    const type = ['class K {', '  a() {}', '  b() {}', '}'];

    expect(await placesOf([...type, ...functionC], ['/*', ...type, '*/', ...functionC])).toEqual([
      'K removed: line 1',
      'K.a removed: line 2',
      'K.b removed: line 3',
    ]);
    expect(
      await placesOf(type, ['class K {', '  a() {}', '  /*', '  b() {}', '  */', '}']),
    ).toEqual([`K modified: ${CHANGED_LINES}`, 'K.b removed: line 3']);
  });

  it('reports the symbols an unbalanced backtick hides or gives back', async () => {
    const balanced = ['const q = 1;', ...functionB, ...functionC];
    const unbalanced = ['const q = `1;', ...functionB, ...functionC];

    expect(await placesOf(balanced, unbalanced)).toEqual([
      'b removed: line 2',
      'c removed: line 5',
      `q modified: ${CHANGED_LINES}`,
    ]);
    expect(await placesOf(unbalanced, balanced)).toEqual([
      'b added: line 2',
      'c added: line 5',
      `q modified: ${CHANGED_LINES}`,
    ]);
  });

  it('reports the symbols a lost closing brace pulls into the function above', async () => {
    expect(
      await placesOf(
        [...functionA, ...functionB, ...functionC],
        [...functionA.slice(0, 2), ...functionB, ...functionC],
      ),
    ).toEqual([`a modified: ${CHANGED_LINES}`, 'b removed: line 4', 'c removed: line 7']);
  });

  it('maps a file whose class or interface has an index signature with no type', async () => {
    const broken = ['class K {', '  [key: string];', '}', 'interface I {', '  [key: string];', '}'];

    expect(await placesOf([...broken, ...functionA], [...broken, ...block('a', 5)])).toEqual([
      `a modified: ${CHANGED_LINES}`,
    ]);
    expect(
      await placesOf(
        ['class K {', '  [key: string]: number;', '}'],
        ['class K {', '  [key: string];', '}'],
      ),
    ).toEqual([`K signature-changed: ${CHANGED_LINES}`]);
  });

  it('reports nothing extra for an unbalanced double quote, which ends at its line', async () => {
    expect(
      await placesOf(['const q = "1";', ...functionB], ['const q = "1;', ...functionB]),
    ).toEqual([`q modified: ${CHANGED_LINES}`]);
  });

  it('reports a later declarator whose shared keyword or modifier changed, with both signatures', async () => {
    const keyword = await edit(['let a = 1,', '  b = 2;'], ['var a = 1,', '  b = 2;']);

    expect(places(keyword.changes)).toEqual([
      `a signature-changed: ${CHANGED_LINES}`,
      'b signature-changed: line 2',
    ]);
    expect(keyword.changes[1]).toMatchObject({
      hunks: [],
      signatureBefore: 'let b;',
      signatureAfter: 'var b;',
    });
    expect(
      await placesOf(['const a = 1,', '  b = 2;'], ['export const a = 1,', '  b = 2;']),
    ).toEqual([`a signature-changed: ${CHANGED_LINES}`, 'b signature-changed: line 2']);
  });

  it('reports a symbol when one of its overloads or accessors is commented out', async () => {
    const overloads = [
      'export function f(a: string): void;',
      'export function f(a: number): void;',
      'export function f(a: unknown): void {}',
    ];

    expect(
      await placesOf(overloads, [
        ...overloads.slice(0, 1),
        '/*',
        ...overloads.slice(1, 2),
        '*/',
        ...overloads.slice(2),
      ]),
    ).toEqual(['f signature-changed: line 1']);
    expect(
      await placesOf(
        ['class K {', '  get v() { return 1; }', '  set v(x: number) {}', '}'],
        ['class K {', '  get v() { return 1; }', '  /*', '  set v(x: number) {}', '  */', '}'],
      ),
    ).toEqual([`K modified: ${CHANGED_LINES}`, 'K.v signature-changed: line 2']);
  });

  it('names each changed declaration on a shared line, which stays under the module symbol', async () => {
    const shared = 'export const A = 1, B = 2;';
    const edited = await edit([shared], ['export const A = 1, B = 3;']);

    expect(places(edited.changes)).toEqual([
      `<module> modified: ${CHANGED_LINES}`,
      'B modified: line 1',
    ]);
    expect(changedLines(edited.changes.flatMap((change) => change.hunks))).toHaveLength(2);
    expect(await placesOf(functionC, [...functionC, shared])).toEqual([
      `<module> added: ${CHANGED_LINES}`,
      'A added: line 4',
      'B added: line 4',
    ]);
    expect(await placesOf([...functionC, shared], functionC)).toEqual([
      `<module> removed: ${CHANGED_LINES}`,
      'A removed: line 4',
      'B removed: line 4',
    ]);
  });

  it('lists the declarations of a commented-out shared line and not the module symbol', async () => {
    const shared = 'export const A = 1, B = 2;';

    expect(await placesOf([shared, ...functionC], ['/*', shared, '*/', ...functionC])).toEqual([
      'A removed: line 1',
      'B removed: line 1',
    ]);
  });

  it('names a changed method of a one-line class, whose line stays under the class', async () => {
    expect(
      await placesOf(['class K { m() { return 1; } }'], ['class K { m() { return 2; } }']),
    ).toEqual([`K modified: ${CHANGED_LINES}`, 'K.m modified: line 1']);
  });

  it('reports the module symbol when a loose statement is commented out', async () => {
    expect(
      await placesOf(
        ['app.use(auth);', 'app.use(log);'],
        ['/*', 'app.use(auth);', '*/', 'app.use(log);'],
      ),
    ).toEqual(['<module> modified: line 4']);
    expect(
      await placesOf(
        [...functionC, 'app.use(auth);'],
        [...functionC, '/*', 'app.use(auth);', '*/'],
      ),
    ).toEqual(['<module> removed: line 4']);
  });

  it('places a module symbol left with only a shared line at that line', async () => {
    const shared = 'export const A = 1, B = 2;';

    expect(await placesOf(['run();', shared], ['/*', 'run();', '*/', shared])).toEqual([
      '<module> modified: line 4',
    ]);
  });

  it('gives the base line, under the head path, of a symbol removed from a renamed file', async () => {
    const result = await run({
      base: { 'src/old.ts': source([...functionA, ...functionB, ...functionC]) },
      head: { 'src/new.ts': source([...functionA, '/*', ...functionB, '*/', ...functionC]) },
      renames: { 'src/old.ts': 'src/new.ts' },
    });

    expect(result.changes).toEqual([
      {
        symbol: { repoId: 'repo', filePath: 'src/new.ts', qualifiedName: 'b' },
        kind: 'function',
        hunks: [],
        line: 4,
        oldFilePath: 'src/old.ts',
        change: 'removed',
        signatureBefore: 'export function b();',
      },
    ]);
  });

  it('counts lines as git does, so a lone carriage return above is not a line', async () => {
    const header = '// one\r// two';

    expect(
      await placesOf(
        [header, ...functionA, ...functionB, ...functionC],
        [header, ...functionA, '/*', ...functionB, '*/', ...functionC],
      ),
    ).toEqual(['b removed: line 5']);
  });

  it('never sets a symbol aside as formatting-only when its signature changed', async () => {
    const keyword = await edit(['let a = 1,', '  b = 2;'], ['var a = 1,', '    b = 2;']);
    const spacing = await edit(['let a = 1,', '  b = 2;'], ['let a = 1,', '    b = 2;']);

    expect(places(keyword.changes)).toEqual([
      `a signature-changed: ${CHANGED_LINES}`,
      `b signature-changed: ${CHANGED_LINES}`,
    ]);
    expect(keyword.formattingOnly).toEqual([]);
    expect(spacing.changes).toEqual([]);
    expect(places(spacing.formattingOnly)).toEqual([`b modified: ${CHANGED_LINES}`]);
  });
});

describe('mapHunksToSymbols reports nothing extra', () => {
  it('for the siblings of a declarator that comes or goes', async () => {
    const two = ['export const A = 1, B = 2;'];
    const three = ['export const A = 1, B = 2, C = 3;'];

    expect(await placesOf(two, three)).toEqual([
      `<module> modified: ${CHANGED_LINES}`,
      'C added: line 1',
    ]);
    expect(await placesOf(three, two)).toEqual([
      `<module> modified: ${CHANGED_LINES}`,
      'C removed: line 1',
    ]);
    expect(
      await placesOf(
        ['export const a = 1,', '  b = 2;'],
        ['export const a = 1,', '  b = 2,', '  c = 3;'],
      ),
    ).toEqual([`b modified: ${CHANGED_LINES}`, `c added: ${CHANGED_LINES}`]);
  });

  it('for a declaration on a shared line whose comment is edited', async () => {
    expect(
      await placesOf(
        ['export const A = 1, B = /* two */ 2;'],
        ['export const A = 1, B = /* the second */ 2;'],
      ),
    ).toEqual([`<module> modified: ${CHANGED_LINES}`]);
  });

  it('for a declaration on a shared line that is only respaced beside a new sibling', async () => {
    expect(
      await placesOf(['export const A = 1, B = 2;'], ['export const A = 1, B =  2, C = 3;']),
    ).toEqual([`<module> modified: ${CHANGED_LINES}`, 'C added: line 1']);
  });

  it('for a function a file header attaches to once the import below it goes, or comes', async () => {
    const header = '/** The header of the file. */';
    const wiring = "import { x } from './x';";

    expect(await placesOf([header, wiring, ...functionA], [header, ...functionA])).toEqual([]);
    expect(await placesOf([header, ...functionA], [header, wiring, ...functionA])).toEqual([]);
  });

  it('for a pure rename', async () => {
    const result = await run({
      base: { 'src/old.ts': source([...functionA, ...functionB]) },
      head: { 'src/new.ts': source([...functionA, ...functionB]) },
      renames: { 'src/old.ts': 'src/new.ts' },
    });

    expect(result.changes).toEqual([]);
  });

  it('for a file that is in the program on one side only', async () => {
    const sides = {
      before: source([...functionA, ...functionB]),
      after: source([...block('a', 5), ...functionB]),
    };
    const entering = await run({
      base: { 'tools/a.ts': sides.before },
      head: { 'src/a.ts': sides.after },
      renames: { 'tools/a.ts': 'src/a.ts' },
      outsideProject: ['tools/a.ts'],
    });
    const leaving = await run({
      base: { 'src/a.ts': sides.before },
      head: { 'tools/a.ts': sides.after },
      renames: { 'src/a.ts': 'tools/a.ts' },
      outsideProject: ['tools/a.ts'],
    });

    expect(places(entering.changes)).toEqual([`a added: ${CHANGED_LINES}`]);
    expect(places(leaving.changes)).toEqual([`a removed: ${CHANGED_LINES}`]);
  });

  it('for the function that stays put when two functions swap places', async () => {
    const { changes } = await edit([...functionA, ...functionB], [...functionB, ...functionA]);

    expect(changes).toHaveLength(1);
    expect(changes[0]?.hunks).not.toEqual([]);
  });

  it('for the declarations of a shared line where only spacing changed', async () => {
    const result = await edit(['export const A = 1, B = 2;'], ['export const A = 1,   B = 2;']);

    expect(result.changes).toEqual([]);
    expect(places(result.formattingOnly)).toEqual([`<module> modified: ${CHANGED_LINES}`]);
  });
});

describe('mapHunksToSymbols for members of a renamed or changed container', () => {
  const first = ['  first() {', '    const one = 1;', '    return one;', '  }'];
  const second = ['  second() {', '    const two = 2;', '    return two;', '  }'];
  const type = (name: string, ...members: string[][]): string[] => [
    `class ${name} {`,
    ...members.flat(),
    '}',
  ];
  const namespace = (name: string, ...statements: string[][]): string[] => [
    `namespace ${name} {`,
    ...statements.flat(),
    '}',
  ];

  it('leaves out the untouched members of a renamed class, whatever is added around them', async () => {
    const third = ['  third() {', '    const three = 3;', '    return three;', '  }'];

    expect(await placesOf(type('Old', first, second), type('New', first, second))).toEqual([
      `New added: ${CHANGED_LINES}`,
      `Old removed: ${CHANGED_LINES}`,
    ]);
    expect(
      await placesOf(type('Old', first, second), [
        'const above = 1;',
        ...type('New', first, third, second),
      ]),
    ).toEqual([
      `New added: ${CHANGED_LINES}`,
      `New.third added: ${CHANGED_LINES}`,
      `Old removed: ${CHANGED_LINES}`,
      `above added: ${CHANGED_LINES}`,
    ]);
  });

  it('leaves out the untouched members of a renamed namespace, a shared line and a class included', async () => {
    const body = [['  export const a = 1, b = 2;'], ['  export class K {'], first, ['  }']];

    expect(await placesOf(namespace('N', ...body), namespace('M', ...body))).toEqual([
      `<module> modified: ${CHANGED_LINES}`,
    ]);
  });

  it('leaves out a class whose own lines are unchanged when one of its methods is edited in a renamed or new namespace', async () => {
    const edited = second.map((line) => line.replace('= 2', '= 4'));
    const before = type('K', first, second);
    const after = type('K', first, edited);

    expect(await placesOf(namespace('N', before), namespace('M', after))).toEqual([
      `<module> modified: ${CHANGED_LINES}`,
      `M.K.second added: ${CHANGED_LINES}`,
      `N.K.second removed: ${CHANGED_LINES}`,
    ]);
    expect(await placesOf(before, namespace('M', after))).toEqual([
      `<module> added: ${CHANGED_LINES}`,
      `K.second removed: ${CHANGED_LINES}`,
      `M.K.second added: ${CHANGED_LINES}`,
    ]);
  });

  it('lists a class on both sides when a line of its own changed in a renamed namespace', async () => {
    const before = type('K', first, second);

    expect(
      await placesOf(
        namespace('N', before),
        namespace('M', type('K', first, ['  // a note', ''], second)),
      ),
    ).toEqual([
      `<module> modified: ${CHANGED_LINES}`,
      `M.K added: ${CHANGED_LINES}`,
      'N.K removed: line 2',
    ]);
  });

  it('leaves out the untouched members of a renamed class beside a namespace of the same name', async () => {
    const merged = namespace('K', functionA);

    expect(
      await placesOf([...type('K', first), ...merged], [...type('L', first), ...merged]),
    ).toEqual([`K removed: ${CHANGED_LINES}`, `L added: ${CHANGED_LINES}`]);
  });

  it('leaves out functions wrapped in a new namespace', async () => {
    expect(
      await placesOf([...functionA, ...functionB], namespace('N', functionA, functionB)),
    ).toEqual([`<module> added: ${CHANGED_LINES}`]);
  });

  it('leaves out the members of a default class given a name', async () => {
    expect(
      await placesOf(
        ['export default class {', ...first, '}'],
        ['export default class Named {', ...first, '}'],
      ),
    ).toEqual([`Named added: ${CHANGED_LINES}`, `default removed: ${CHANGED_LINES}`]);
  });

  it('lists a method on both sides when only the boundary between two classes moved', async () => {
    const third = ['  third() {}'];

    expect(
      await placesOf(
        [...type('K', first), ...type('L', second, third)],
        [...type('K', first, second), ...type('L', third)],
      ),
    ).toEqual([
      `K modified: ${CHANGED_LINES}`,
      'K.second added: line 6',
      `L modified: ${CHANGED_LINES}`,
      'L.second removed: line 8',
    ]);
  });

  it('never calls the lines that move a member between two classes or namespaces formatting-only', async () => {
    const third = ['  third() {}'];
    const classes = await edit(
      [...type('K', first), ...type('L', second, third)],
      [...type('K', first, second), ...type('L', third)],
    );
    const namespaces = await edit(
      [...namespace('N', functionA), ...namespace('M', functionB, functionC)],
      [...namespace('N', functionA, functionB), ...namespace('M', functionC)],
    );

    expect(classes.formattingOnly).toEqual([]);
    expect(places(classes.changes)).toEqual([
      `K modified: ${CHANGED_LINES}`,
      'K.second added: line 6',
      `L modified: ${CHANGED_LINES}`,
      'L.second removed: line 8',
    ]);
    expect(namespaces.formattingOnly).toEqual([]);
    expect(places(namespaces.changes)).toEqual([
      `<module> modified: ${CHANGED_LINES}`,
      'M.b removed: line 7',
      'N.b added: line 5',
    ]);
  });

  it('keeps a respaced member formatting-only when its class gains another', async () => {
    const respaced = first.map((line) => line.replace('= 1', '=  1'));
    const result = await edit(type('K', first), type('K', respaced, second));

    expect(places(result.formattingOnly)).toEqual([`K.first modified: ${CHANGED_LINES}`]);
    expect(places(result.changes)).toEqual([`K.second added: ${CHANGED_LINES}`]);
  });

  it('lists the members that move when two classes merge or one splits', async () => {
    const apart = [...type('K', first), ...type('L', second)];
    const merged = type('K', first, second);

    expect(await placesOf(apart, merged)).toEqual([
      `K modified: ${CHANGED_LINES}`,
      'K.second added: line 6',
      `L removed: ${CHANGED_LINES}`,
      'L.second removed: line 8',
    ]);
    expect(await placesOf(merged, apart)).toEqual([
      `K modified: ${CHANGED_LINES}`,
      'K.second removed: line 6',
      `L added: ${CHANGED_LINES}`,
      'L.second added: line 8',
    ]);
  });

  it('lists the members that move when two namespaces merge', async () => {
    expect(
      await placesOf(
        [...namespace('N', functionA), ...namespace('M', functionB)],
        namespace('N', functionA, functionB),
      ),
    ).toEqual([`<module> modified: ${CHANGED_LINES}`, 'M.b removed: line 7', 'N.b added: line 5']);
  });

  it('lists the edited member of a renamed class and leaves the others out', async () => {
    const edited = second.map((line) => line.replace('= 2', '= 4'));

    expect(await placesOf(type('Old', first, second), type('New', first, edited))).toEqual([
      `New added: ${CHANGED_LINES}`,
      `New.second added: ${CHANGED_LINES}`,
      `Old removed: ${CHANGED_LINES}`,
      `Old.second removed: ${CHANGED_LINES}`,
    ]);
  });

  it('lists the members of a renamed one-line class, whose line changed', async () => {
    expect(
      await placesOf(['class Old { m() { return 1; } }'], ['class New { m() { return 1; } }']),
    ).toEqual([
      `New added: ${CHANGED_LINES}`,
      'New.m added: line 1',
      `Old removed: ${CHANGED_LINES}`,
      'Old.m removed: line 1',
    ]);
  });

  it('lists a declarator whose keyword changed in a renamed namespace', async () => {
    expect(
      await placesOf(
        namespace('N', ['  export let a = 1,', '    b = 2;']),
        namespace('M', ['  export var a = 1,', '    b = 2;']),
      ),
    ).toEqual([
      `<module> modified: ${CHANGED_LINES}`,
      `M.a added: ${CHANGED_LINES}`,
      'M.b added: line 3',
      `N.a removed: ${CHANGED_LINES}`,
      'N.b removed: line 3',
    ]);
  });
});

describe('mapHunksToSymbols abort', () => {
  function manyFiles(count: number): InMemoryChange {
    const names = Array.from({ length: count }, (_, index) => `src/file-${String(index)}.ts`);

    return {
      base: Object.fromEntries(names.map((name) => [name, 'export const value = 1;\n'])),
      head: Object.fromEntries(names.map((name) => [name, 'export const value = 2;\n'])),
    };
  }

  it('rejects with the reason when the signal is already aborted', async () => {
    const controller = new AbortController();
    const reason = new Error('stop');

    controller.abort(reason);

    await expect(
      mapHunksToSymbols({ ...inMemoryChange(manyFiles(1)), signal: controller.signal }),
    ).rejects.toBe(reason);
  });

  it('yields between chunks of files and stops at the next one once aborted', async () => {
    const controller = new AbortController();
    const reason = new Error('stop');
    const pending = mapHunksToSymbols({
      ...inMemoryChange(manyFiles(120)),
      signal: controller.signal,
    });

    controller.abort(reason);

    await expect(pending).rejects.toBe(reason);
  });

  it('stops after the file in hand when aborted, however few files there are', async () => {
    const controller = new AbortController();
    const reason = new Error('stop');
    const pending = mapHunksToSymbols({
      ...inMemoryChange(manyFiles(2)),
      signal: controller.signal,
    });

    controller.abort(reason);

    await expect(pending).rejects.toBe(reason);
  });

  it('maps every file when the signal never fires', async () => {
    const result = await mapHunksToSymbols({
      ...inMemoryChange(manyFiles(120)),
      signal: new AbortController().signal,
    });

    expect(result.changes).toHaveLength(120);
  });
});

const NG = "import { Component } from '@angular/core';\n";

function stringAt(text: string, literal: string): { start: number; end: number } {
  const start = text.indexOf(literal);

  return { start, end: start + literal.length };
}

function component(name: string, options: string): string {
  return `${NG}@Component({ ${options} })\nexport class ${name} {}\n`;
}

describe('mapHunksToSymbols for linked template and style files', () => {
  it('owns a changed template and style file by the class that links them', async () => {
    const result = await run({
      base: {
        'src/card.ts': component(
          'Card',
          "templateUrl: './card.html', styleUrls: ['./card.css', './extra.css']",
        ),
        'src/card.html': '<p>old</p>\n',
        'src/card.css': 'p { color: red; }\n',
        'src/extra.css': 'a {}\n',
      },
      head: {
        'src/card.ts': component(
          'Card',
          "templateUrl: './card.html', styleUrls: ['./card.css', './extra.css']",
        ),
        'src/card.html': '<p>new</p>\n',
        'src/card.css': 'p { color: blue; }\n',
        'src/extra.css': 'a { b: c; }\n',
      },
    });

    expect(brief(result.changes)).toEqual([
      'src/card.ts#Card.<styles> styles modified',
      'src/card.ts#Card.<template> template modified',
    ]);
    expect(result.changes.map((change) => change.hunks.map((hunk) => hunk.filePath))).toEqual([
      ['src/card.css', 'src/extra.css'],
      ['src/card.html'],
    ]);
    expect(result.changes[0]).toMatchObject({ change: 'modified', signature: '' });
    expect(result.unattributedHunks).toEqual([]);
    expect(result.resourceOwners).toEqual([
      {
        symbol: { repoId: 'repo', filePath: 'src/card.ts', qualifiedName: 'Card.<styles>' },
        usedBy: [{ repoId: 'repo', filePath: 'src/card.ts', qualifiedName: 'Card' }],
      },
      {
        symbol: { repoId: 'repo', filePath: 'src/card.ts', qualifiedName: 'Card.<template>' },
        usedBy: [{ repoId: 'repo', filePath: 'src/card.ts', qualifiedName: 'Card' }],
      },
    ]);
    expect(result.warnings).toEqual([]);
  });

  it('owns a changed template by the class that links it under another Unicode form of its name', async () => {
    const card = component('Card', "templateUrl: './caf\u00e9.html'");
    const result = await run({
      base: { 'src/card.ts': card, 'src/cafe\u0301.html': '<p>one</p>\n' },
      head: { 'src/card.ts': card, 'src/cafe\u0301.html': '<p>two</p>\n' },
    });

    expect(brief(result.changes)).toEqual(['src/card.ts#Card.<template> template modified']);
    expect(result.unattributedHunks).toEqual([]);
  });

  it('slices a template that moved from one class to another within one hunk', async () => {
    const result = await run({
      base: {
        'src/a.ts': component('A', "templateUrl: './x.html'"),
        'src/b.ts': component('B', "selector: 'b'"),
        'src/x.html': 'l1\nl2\nl3\nold\nm1\nm2\nl4\nl5\nl6\n',
      },
      head: {
        'src/a.ts': component('A', "selector: 'a'"),
        'src/b.ts': component('B', "templateUrl: './x.html'"),
        'src/x.html': 'l1\nl2\nl3\nm1\nm2\nnew\nl4\nl5\nl6\n',
      },
    });
    const template = (name: string): SymbolChange | undefined =>
      result.changes.find((change) => change.symbol.qualifiedName === name);

    expect(brief(result.changes.filter((change) => change.kind === 'template'))).toEqual([
      'src/a.ts#A.<template> template removed',
      'src/b.ts#B.<template> template added',
    ]);
    expect(template('A.<template>')?.hunks.map((hunk) => hunk.lines)).toEqual([
      [' l1', ' l2', ' l3', '-old'],
    ]);
    expect(template('B.<template>')?.hunks.map((hunk) => hunk.lines)).toEqual([
      [' m1', ' m2', '+new', ' l4', ' l5', ' l6'],
    ]);
  });

  it('shows a removed blank line of a template that moved between classes with code', async () => {
    const result = await run({
      base: {
        'src/a.ts': component('A', "templateUrl: './x.html'"),
        'src/b.ts': component('B', "selector: 'b'"),
        'src/x.html': 'l1\nl2\nl3\nm1\n\nm2\nl4\nl5\nl6\n',
      },
      head: {
        'src/a.ts': component('A', "selector: 'a'"),
        'src/b.ts': component('B', "templateUrl: './x.html'"),
        'src/x.html': 'l1\nl2\nl3\nnew1\nm1\nm2\nnew2\nl4\nl5\nl6\n',
      },
    });
    const removed = result.changes.find((change) => change.symbol.qualifiedName === 'A.<template>');

    expect(removed?.hunks.map((hunk) => hunk.lines)).toEqual([[' m1', '-']]);
  });

  it('keeps same-named classes in different files apart', async () => {
    const files = (text: string): Record<string, string> => ({
      'src/a/foo.ts': component('Foo', "templateUrl: './foo.html'"),
      'src/a/foo.html': `${text}\n`,
      'src/b/foo.ts': component('Foo', "templateUrl: './foo.html'"),
      'src/b/foo.html': `${text}\n`,
    });
    const result = await run({ base: files('old'), head: files('new') });

    expect(brief(result.changes)).toEqual([
      'src/a/foo.ts#Foo.<template> template modified',
      'src/b/foo.ts#Foo.<template> template modified',
    ]);
  });

  it('never calls a template change formatting-only', async () => {
    const result = await run({
      base: {
        'src/a.ts': component('A', "templateUrl: './a.html'"),
        'src/a.html': '<p>\n  x\n</p>\n',
      },
      head: {
        'src/a.ts': component('A', "templateUrl: './a.html'"),
        'src/a.html': '<p>\n    x\n</p>\n',
      },
    });

    expect(result.formattingOnly).toEqual([]);
    expect(brief(result.changes)).toEqual(['src/a.ts#A.<template> template modified']);
  });

  it('names a file several classes link after the file, used by the head-side classes', async () => {
    const result = await run({
      base: {
        'src/a.ts': component('A', "styleUrls: ['./table.css']"),
        'src/b.ts': component('B', "styleUrls: ['./table.css']"),
        'src/c.ts': component('C', "selector: 'c'"),
        'src/table.css': 'td {}\n',
      },
      head: {
        'src/a.ts': component('A', "selector: 'a'"),
        'src/b.ts': component('B', "styleUrls: ['./table.css']"),
        'src/c.ts': component('C', "styleUrls: ['./table.css']"),
        'src/table.css': 'td { x: y; }\n',
      },
    });

    expect(brief(result.changes.filter((change) => change.kind === 'styles'))).toEqual([
      'src/table.css#<styles> styles modified',
    ]);
    expect(result.resourceOwners).toEqual([
      {
        symbol: { repoId: 'repo', filePath: 'src/table.css', qualifiedName: '<styles>' },
        usedBy: [
          { repoId: 'repo', filePath: 'src/b.ts', qualifiedName: 'B' },
          { repoId: 'repo', filePath: 'src/c.ts', qualifiedName: 'C' },
        ],
      },
    ]);
  });

  it('warns when a linked file is renamed to a script file, leaving its lines not in the project', async () => {
    const result = await run({
      base: {
        'src/x.ts': component('X', "templateUrl: './card.html'"),
        'src/card.html': '<p>a</p>\n<p>b</p>\n<p>c</p>\n',
      },
      head: {
        'src/x.ts': component('X', "selector: 'x'"),
        'src/card.ts': '<p>a</p>\n<p>b</p>\n<p>c</p>\nexport const card = 1;\n',
      },
      renames: { 'src/card.html': 'src/card.ts' },
    });

    expect(result.warnings).toEqual([
      'src/card.html → src/card.ts: renamed between a linked template file and a script file; its base lines are not attributed to src/x.ts#X.<template>',
    ]);
  });

  it('warns, and leaves the file not in the project, when classes link it in both roles', async () => {
    const files = (text: string): Record<string, string> => ({
      'src/a.ts': component('A', "templateUrl: './x.html'"),
      'src/b.ts': component('B', "styleUrls: ['./x.html']"),
      'src/x.html': `${text}\n`,
    });
    const result = await run({ base: files('old'), head: files('new') });

    expect(result.changes.filter((change) => change.kind !== 'class')).toEqual([]);
    expect(result.unattributedHunks.map((hunk) => hunk.reason)).toEqual(['not-in-project']);
    expect(result.warnings).toEqual([
      'src/x.html: linked as a template and as styles by different classes (base and head)',
    ]);
  });

  it('reads links on every run, so a script-only diff reports unlinkable references and returns the links', async () => {
    const broken = component('Broken', "styleUrls: ['./missing.css']");
    const card = component('Card', "templateUrl: './card.html'");
    const result = await run({
      base: {
        'src/broken.ts': broken,
        'src/card.ts': card,
        'src/card.html': 'x\n',
        'src/a.ts': 'export const a = 1;\n',
      },
      head: {
        'src/broken.ts': broken,
        'src/card.ts': card,
        'src/card.html': 'x\n',
        'src/a.ts': 'export const a = 2;\n',
      },
    });
    const linked = {
      path: 'src/card.html',
      kind: 'template',
      shared: false,
      symbol: { filePath: 'src/card.ts', qualifiedName: 'Card.<template>' },
      users: [{ filePath: 'src/card.ts', qualifiedName: 'Card' }],
      entries: [
        {
          user: { filePath: 'src/card.ts', qualifiedName: 'Card' },
          entries: [stringAt(card, "'./card.html'")],
        },
      ],
    };

    expect(brief(result.changes)).toEqual(['src/a.ts#a variable modified']);
    expect(result.warnings).toEqual([
      "src/broken.ts: Broken styleUrls `'./missing.css'`: not found (base and head)",
    ]);
    expect(result.linkedResources).toEqual({ base: [linked], head: [linked] });
  });

  it('lists the linked files of each side with the class paths of that side, sorted by path', async () => {
    const a = component('A', "templateUrl: './shared.html', styleUrl: './a.css'");
    const b = component('B', "templateUrl: './shared.html'");
    const result = await run({
      base: {
        'src/old.ts': `${a}\nexport const v = 1;\n`,
        'src/b.ts': b,
        'src/shared.html': 'x\n',
        'src/a.css': 'p {}\n',
      },
      head: {
        'src/new.ts': `${a}\nexport const v = 2;\n`,
        'src/b.ts': b,
        'src/shared.html': 'x\n',
        'src/a.css': 'p {}\n',
      },
      renames: { 'src/old.ts': 'src/new.ts' },
    });
    const side = (classPath: string): unknown => [
      {
        path: 'src/a.css',
        kind: 'styles',
        shared: false,
        symbol: { filePath: 'src/new.ts', qualifiedName: 'A.<styles>' },
        users: [{ filePath: classPath, qualifiedName: 'A' }],
        entries: [
          {
            user: { filePath: classPath, qualifiedName: 'A' },
            entries: [stringAt(a, "'./a.css'")],
          },
        ],
      },
      {
        path: 'src/shared.html',
        kind: 'template',
        shared: true,
        symbol: { filePath: 'src/shared.html', qualifiedName: '<template>' },
        users: [
          { filePath: 'src/b.ts', qualifiedName: 'B' },
          { filePath: classPath, qualifiedName: 'A' },
        ],
        entries: [
          {
            user: { filePath: 'src/b.ts', qualifiedName: 'B' },
            entries: [stringAt(b, "'./shared.html'")],
          },
          {
            user: { filePath: classPath, qualifiedName: 'A' },
            entries: [stringAt(a, "'./shared.html'")],
          },
        ],
      },
    ];

    expect(result.linkedResources).toEqual({ base: side('src/old.ts'), head: side('src/new.ts') });
  });

  it('keeps an edit whole under the head owner when a class links the file on both sides', async () => {
    const one = component('A', "styleUrls: ['./table.css']");
    const shared = {
      'src/a.ts': one,
      'src/b.ts': component('B', "styleUrls: ['./table.css']"),
    };
    const alone = { 'src/a.ts': one, 'src/b.ts': component('B', "selector: 'b'") };
    const becomesShared = await run({
      base: { ...alone, 'src/table.css': 'td {}\n' },
      head: { ...shared, 'src/table.css': 'td { x: y; }\n' },
    });
    const stopsBeingShared = await run({
      base: { ...shared, 'src/table.css': 'td {}\n' },
      head: { ...alone, 'src/table.css': 'td { x: y; }\n' },
    });

    const styles = (result: MapHunksToSymbolsResult): SymbolChange[] =>
      result.changes.filter((change) => change.kind === 'styles');

    expect(brief(styles(becomesShared))).toEqual(['src/table.css#<styles> styles modified']);
    expect(changedLines(styles(becomesShared).flatMap((change) => change.hunks))).toEqual([
      '-td {}',
      '+td { x: y; }',
    ]);
    expect(brief(styles(stopsBeingShared))).toEqual(['src/a.ts#A.<styles> styles modified']);
    expect(changedLines(styles(stopsBeingShared).flatMap((change) => change.hunks))).toEqual([
      '-td {}',
      '+td { x: y; }',
    ]);
  });

  it('takes a removed shared file from base, naming its users by head-side paths', async () => {
    const result = await run({
      base: {
        'src/old.ts': component('A', "styleUrls: ['./table.css']"),
        'src/b.ts': component('B', "styleUrls: ['./table.css']"),
        'src/table.css': 'td {}\n',
      },
      head: {
        'src/new.ts': component('A', "selector: 'a'"),
        'src/b.ts': component('B', "selector: 'b'"),
      },
      renames: { 'src/old.ts': 'src/new.ts' },
    });

    expect(brief(result.changes.filter((change) => change.kind === 'styles'))).toEqual([
      'src/table.css#<styles> styles removed',
    ]);
    expect(result.resourceOwners).toEqual([
      {
        symbol: { repoId: 'repo', filePath: 'src/table.css', qualifiedName: '<styles>' },
        usedBy: [
          { repoId: 'repo', filePath: 'src/b.ts', qualifiedName: 'B' },
          { repoId: 'repo', filePath: 'src/new.ts', qualifiedName: 'A' },
        ],
      },
    ]);
  });

  it('records the old class path when the linking class file was renamed', async () => {
    const result = await run({
      base: { 'src/old.ts': component('A', "templateUrl: './a.html'"), 'src/a.html': 'x\n' },
      head: { 'src/new.ts': component('A', "templateUrl: './a.html'"), 'src/a.html': 'y\n' },
      renames: { 'src/old.ts': 'src/new.ts' },
    });

    expect(result.changes).toEqual([
      expect.objectContaining({
        symbol: { repoId: 'repo', filePath: 'src/new.ts', qualifiedName: 'A.<template>' },
        oldFilePath: 'src/old.ts',
        change: 'modified',
      }),
    ]);
  });

  it('leaves unlinked files not in the project and reports unlinkable references once per side', async () => {
    const legacy = component('Legacy', "templateUrl: BASE + 'legacy.html'");
    const result = await run({
      base: { 'src/legacy.ts': legacy, 'src/legacy.html': 'x\n', 'src/i18n/en.json': '{}\n' },
      head: {
        'src/legacy.ts': legacy,
        'src/legacy.html': 'y\n',
        'src/i18n/en.json': '{ "a": 1 }\n',
        'src/broken.ts': component('Broken', "styleUrls: ['./missing.css']"),
      },
    });

    expect(
      result.unattributedHunks
        .filter((entry) => entry.reason === 'not-in-project')
        .map((entry) => entry.hunk.filePath),
    ).toEqual(['src/i18n/en.json', 'src/legacy.html']);
    expect(result.warnings).toEqual([
      "src/broken.ts: Broken styleUrls `'./missing.css'`: not found (head)",
      "src/legacy.ts: Legacy templateUrl `BASE + 'legacy.html'`: not a string literal (base and head)",
    ]);
  });
});
