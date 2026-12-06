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

    expect(brief(real.changes)).toEqual(['src/a.ts#<module> module modified']);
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

    expect(brief(added.changes)).toEqual(['src/a.ts#<module> module added']);
    expect(brief(removed.changes)).toEqual(['src/a.ts#<module> module removed']);
    expect(brief(edited.changes)).toEqual(['src/a.ts#<module> module modified']);
  });

  it('reports a keyword change in a multi-declarator statement under the first declarator', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export let a = 1,\n  b = 2;\n' },
      head: { 'src/a.ts': 'export var a = 1,\n  b = 2;\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#a variable signature-changed']);
  });

  it('owns a non-last declarator line with a trailing comment by that declarator', async () => {
    const result = await run({
      base: { 'src/a.ts': 'export const a = 1, // first\n  b = 2;\n' },
      head: { 'src/a.ts': 'export const a = 3, // first\n  b = 2;\n' },
    });

    expect(brief(result.changes)).toEqual(['src/a.ts#a variable modified']);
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
