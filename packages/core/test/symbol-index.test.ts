import { describe, expect, it } from 'vitest';
import { Project, ts } from 'ts-morph';
import {
  indexSymbols,
  MODULE_SYMBOL,
  projectSourceFile,
  type SymbolEntry,
} from '../src/pipeline/symbol-index.js';

function parse(text: string): ts.SourceFile {
  return ts.createSourceFile('/repo/src/file.ts', text, ts.ScriptTarget.Latest, true);
}

function summary(text: string): [string, string][] {
  return indexSymbols(parse(text)).map((entry) => [entry.qualifiedName, entry.kind]);
}

function entryNamed(text: string, name: string): { entry: SymbolEntry; texts: string[] } {
  const entry = indexSymbols(parse(text)).find((candidate) => candidate.qualifiedName === name);

  if (entry === undefined) {
    throw new Error(`no symbol ${name}`);
  }

  return { entry, texts: entry.spans.map((span) => text.slice(span.start, span.end)) };
}

describe('indexSymbols', () => {
  it('indexes module-level declarations, exported or not, with their kinds', () => {
    const text = [
      'export function a() {}',
      'function b() {}',
      'export class C {}',
      'interface I { x: number }',
      'type T = string;',
      'enum E { A, B }',
      'const v = 1;',
      'export const f = () => 1;',
      'const g = function () {};',
      'export const handler = wrap(async () => 1);',
    ].join('\n');

    expect(summary(text)).toEqual([
      ['a', 'function'],
      ['b', 'function'],
      ['C', 'class'],
      ['I', 'interface'],
      ['T', 'type-alias'],
      ['E', 'enum'],
      ['v', 'variable'],
      ['f', 'function'],
      ['g', 'function'],
      ['handler', 'variable'],
    ]);
  });

  it('names static members `Class.static.member`, apart from instance members', () => {
    const text = [
      'class K {',
      '  static count = 0;',
      '  static bar(): number { return 1; }',
      '  bar(): string { return ""; }',
      '}',
    ].join('\n');

    expect(summary(text)).toEqual([
      ['K', 'class'],
      ['K.static.count', 'property'],
      ['K.static.bar', 'method'],
      ['K.bar', 'method'],
    ]);
  });

  it('indexes class members: methods, constructor, accessors and properties', () => {
    const text = [
      'class Svc {',
      '  [key: string]: unknown;',
      '  static { init(); }',
      '  users$ = this.store.pipe(map((u) => u));',
      '  #secret = 1;',
      '  constructor(private store: Store) {}',
      '  run(): void {}',
      '  get value() { return 1; }',
      '  set value(v) {}',
      '  [Symbol.iterator]() {}',
      "  'quoted-name'() {}",
      '}',
    ].join('\n');

    expect(summary(text)).toEqual([
      ['Svc', 'class'],
      ['Svc.users$', 'property'],
      ['Svc.#secret', 'property'],
      ['Svc.constructor', 'method'],
      ['Svc.run', 'method'],
      ['Svc.value', 'method'],
      ['Svc.[Symbol.iterator]', 'method'],
      ["Svc.'quoted-name'", 'method'],
    ]);
  });

  it('never indexes locals, nested functions, object-literal members or type members', () => {
    const text = [
      'function outer() {',
      '  const local = 1;',
      '  function nested() {}',
      '  return class Inner { m() {} };',
      '}',
      'const obj = { method() {}, prop: 1 };',
      'interface Shape { area(): number }',
    ].join('\n');

    expect(summary(text)).toEqual([
      ['outer', 'function'],
      ['obj', 'variable'],
      ['Shape', 'interface'],
    ]);
  });

  it('names default exports `default`', () => {
    expect(summary('export default function () {}')).toEqual([['default', 'function']]);
    expect(summary('export default class { m() {} }')).toEqual([
      ['default', 'class'],
      ['default.m', 'method'],
    ]);
    expect(summary('export default { a: 1 };')).toEqual([['default', 'variable']]);
  });

  it('names an `export =` of an expression `export=`', () => {
    expect(summary('export = function handler() {};')).toEqual([['export=', 'function']]);
    expect(summary('export = { run() {} };')).toEqual([['export=', 'variable']]);
  });

  it('gives a default or `export =` function expression kind function, as for a variable', () => {
    expect(summary('export default () => 1;')).toEqual([['default', 'function']]);
    expect(summary('export = async function () {};')).toEqual([['export=', 'function']]);
    expect(summary('export default wrap(() => 1);')).toEqual([['default', 'variable']]);
  });

  it('treats import and export wiring as no symbol', () => {
    const text = [
      "import { a } from './a';",
      "import fs = require('fs');",
      "export { a } from './a';",
      "export * from './b';",
      'const local = 1;',
      'export default local;',
    ].join('\n');

    expect(summary(text)).toEqual([['local', 'variable']]);
    expect(summary('const x = 1;\nexport = x;')).toEqual([['x', 'variable']]);
  });

  it('qualifies namespace members and gives the namespace itself to the module symbol', () => {
    const text = [
      'namespace A.B {',
      '  export function f() {}',
      '  setup();',
      '}',
      "declare module 'lib' {",
      '  export function g(): void;',
      '}',
      'declare global {',
      '  function h(): void;',
      '}',
      'function f() {}',
      'namespace f { export const x = 1; }',
    ].join('\n');

    expect(summary(text)).toEqual([
      [MODULE_SYMBOL, 'module'],
      ['A.B.f', 'function'],
      ["'lib'.g", 'function'],
      ['global.h', 'function'],
      ['f', 'function'],
      ['f.x', 'variable'],
    ]);
    expect(entryNamed(text, MODULE_SYMBOL).entry.spans).toHaveLength(4);
  });

  it('gives loose top-level statements and destructuring to the module symbol', () => {
    const text = [
      "router.get('/x', (req, res) => {",
      '  res.send(1);',
      '});',
      'const { a, b } = config;',
      'function named() {}',
    ].join('\n');
    const { texts } = entryNamed(text, MODULE_SYMBOL);

    expect(summary(text)).toEqual([
      [MODULE_SYMBOL, 'module'],
      ['named', 'function'],
    ]);
    expect(texts).toEqual([
      "router.get('/x', (req, res) => {\n  res.send(1);\n});",
      'const { a, b } = config;',
    ]);
  });

  it('has no module symbol when the file has no loose statements', () => {
    expect(summary("import { a } from './a';\nexport function f() {}")).toEqual([
      ['f', 'function'],
    ]);
  });

  it('gives a top-level line shared by two symbols to the module symbol', () => {
    const text = ['export const A = 1, B = 2;', 'function f() {}  function g() {}'].join('\n');

    expect(summary(text)).toEqual([
      [MODULE_SYMBOL, 'module'],
      ['A', 'variable'],
      ['B', 'variable'],
      ['f', 'function'],
      ['g', 'function'],
    ]);
    expect(entryNamed(text, MODULE_SYMBOL).texts).toEqual([
      'export const A = 1, B = 2;',
      'function f() {}  function g() {}',
    ]);
  });

  it('merges declarations sharing a name into one symbol with one span each', () => {
    const text = [
      'class K {',
      '  get v() { return 1; }',
      '  between() {}',
      '  set v(x) {}',
      '}',
      'function over(a: string): void;',
      'function over(a: number): void;',
      'function over(a: unknown) {}',
      'interface K { extra: number }',
    ].join('\n');
    const accessor = entryNamed(text, 'K.v');
    const overloads = entryNamed(text, 'over');
    const merged = entryNamed(text, 'K');

    expect(accessor.texts).toEqual(['get v() { return 1; }', 'set v(x) {}']);
    expect(accessor.entry.declarations).toHaveLength(2);
    expect(overloads.entry.spans).toHaveLength(3);
    expect(merged.entry.kind).toBe('class');
    expect(merged.texts[1]).toBe('interface K { extra: number }');
  });

  it('starts a span at its JSDoc and decorators', () => {
    const text = [
      '/** Doc for f. */',
      'export function f() {}',
      '// a plain comment is not part of g',
      'function g() {}',
      'class C {',
      '  /** Doc for m. */',
      '  @Input() m = 1;',
      '}',
    ].join('\n');

    expect(entryNamed(text, 'f').texts).toEqual(['/** Doc for f. */\nexport function f() {}']);
    expect(entryNamed(text, 'g').texts).toEqual(['function g() {}']);
    expect(entryNamed(text, 'C.m').texts).toEqual(['/** Doc for m. */\n  @Input() m = 1;']);
  });

  it('spans a single declarator over its whole statement, and splits several declarators', () => {
    const single = '/** Doc. */\nexport const one = 1;';
    const several = 'export const A = 1, B = 2;';

    expect(entryNamed(single, 'one').texts).toEqual([single]);
    expect(entryNamed(several, 'A').texts).toEqual(['export const A = 1,']);
    expect(entryNamed(several, 'B').texts).toEqual(['B = 2;']);
  });

  it('extends a span over a comment that ends its last line or starts its first', () => {
    const text = [
      'const kept = 1; // trailing',
      '/* leading */ function f() {} // after f',
      'const a = 1, // first',
      '  b = 2;',
      'function g() {} /* not alone */ const c = 3;',
    ].join('\n');

    expect(entryNamed(text, 'kept').texts).toEqual(['const kept = 1; // trailing']);
    expect(entryNamed(text, 'f').texts).toEqual(['/* leading */ function f() {} // after f']);
    expect(entryNamed(text, 'a').texts).toEqual(['const a = 1, // first']);
    expect(entryNamed(text, 'b').texts).toEqual(['b = 2;']);
    expect(entryNamed(text, 'g').texts).toEqual(['function g() {}']);
  });

  it('sorts by first span start, then by end descending, then by name', () => {
    const text = 'class Outer { m() {} }\nfunction after() {}';

    expect(summary(text)).toEqual([
      ['Outer', 'class'],
      ['Outer.m', 'method'],
      ['after', 'function'],
    ]);
  });
});

describe('projectSourceFile', () => {
  function side(): Parameters<typeof projectSourceFile>[0] {
    const project = new Project({ useInMemoryFileSystem: true });

    project.createSourceFile('/repo/src/a.ts', 'export const a = 1;');
    project.createSourceFile('/repo/data.json', '{}');
    project.createSourceFile('/repo/other.ts', 'export const o = 1;');

    return {
      project,
      root: '/repo',
      projectFiles: ['data.json', 'src/a.ts'],
      resolvedImport: () => undefined,
      resolveModule: () => undefined,
    };
  }

  it('finds a project script file from its repo-relative path', () => {
    expect(projectSourceFile(side(), 'src/a.ts')?.text).toBe('export const a = 1;');
  });

  it('skips files outside the program and non-script program files', () => {
    expect(projectSourceFile(side(), 'other.ts')).toBeUndefined();
    expect(projectSourceFile(side(), 'data.json')).toBeUndefined();
  });
});
