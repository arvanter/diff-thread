import { describe, expect, it } from 'vitest';
import { ts } from 'ts-morph';
import { signatureText } from '../src/pipeline/signature-text.js';
import { indexSymbols } from '../src/pipeline/symbol-index.js';

function signature(text: string, name: string): string {
  const file = ts.createSourceFile('/repo/f.ts', text, ts.ScriptTarget.Latest, true);
  const entry = indexSymbols(file).find((candidate) => candidate.qualifiedName === name);

  if (entry === undefined) {
    throw new Error(`no symbol ${name}`);
  }

  return signatureText(entry);
}

function sameSignature(before: string, after: string, name: string): boolean {
  return signature(before, name) === signature(after, name);
}

describe('signatureText', () => {
  it('prints a function head without its body, comments or JSDoc', () => {
    expect(
      signature(
        '/** Doc. */\nexport function f(a: number /* why */): string {\n  return "";\n}',
        'f',
      ),
    ).toBe('export function f(a: number): string;');
  });

  it('prints a variable keyword, name and annotation without its initializer', () => {
    expect(signature('export const limit: number = 10;', 'limit')).toBe(
      'export const limit: number;',
    );
  });

  it('prints a declaration the same way whether or not it had a body or initializer', () => {
    expect(
      sameSignature("class C { mode: 'a' | 'b' = 'a'; }", "class C { mode: 'a' | 'b'; }", 'C.mode'),
    ).toBe(true);
    expect(
      sameSignature(
        "function f(x: 'a'): void;\nfunction f(x: 'a'): void {}",
        "function f(x: 'a'): void;\nfunction f(x: 'a'): void;",
        'f',
      ),
    ).toBe(true);
  });

  it('prints CRLF and LF versions of a multi-line literal in a declaration the same', () => {
    const text = 'export type T = `a\nb`;\ninterface I { s: "x\\\ny"; }\n';

    expect(sameSignature(text, text.replace(/\n/g, '\r\n'), 'T')).toBe(true);
    expect(sameSignature(text, text.replace(/\n/g, '\r\n'), 'I')).toBe(true);
  });

  it('ignores a re-wrapped destructured parameter with a trailing comma', () => {
    expect(
      sameSignature(
        'export function C({ a, b }: P, [c, d]: Q): void {}',
        'export function C(\n  {\n    a,\n    b,\n  }: P,\n  [\n    c,\n    d,\n  ]: Q,\n): void {}',
        'C',
      ),
    ).toBe(true);
    expect(sameSignature('function C({ a }: P) {}', 'function C({ a, b }: P) {}', 'C')).toBe(false);
  });

  it('prints an `export =` head as `export =`', () => {
    expect(signature('export = { run() {} };', 'export=')).toBe('export =');
    expect(signature('export = (a: number): number => a;', 'export=')).toBe(
      'export = (a: number): number => {\n};',
    );
    expect(signature('export default (a: number): number => a;', 'default')).toBe(
      'export default (a: number): number => {\n};',
    );
  });

  it('gives the module symbol an empty signature', () => {
    expect(signature('start();', '<module>')).toBe('');
  });

  describe('functions, methods, constructors and accessors', () => {
    it('ignore body changes, whitespace, comments and line endings', () => {
      expect(
        sameSignature(
          'function f(a: number) {\n  return 1;\n}',
          'function f(a: number) {\n  return 2;\n}',
          'f',
        ),
      ).toBe(true);
      expect(
        sameSignature('function f(a: number) {}', 'function  f(\n  a: number, // the a\n) {}', 'f'),
      ).toBe(true);
      expect(
        sameSignature(
          'function f(\n  a: number,\n) {}',
          'function f(\r\n  a: number,\r\n) {}',
          'f',
        ),
      ).toBe(true);
    });

    it('change with parameters, defaults, type parameters, modifiers and return annotations', () => {
      const base = 'export function f<T>(a: T, b = 1): T { return a; }';

      expect(sameSignature(base, 'export function f<T>(a: T, c = 1): T { return a; }', 'f')).toBe(
        false,
      );
      expect(sameSignature(base, 'export function f<T>(a: T, b = 2): T { return a; }', 'f')).toBe(
        false,
      );
      expect(
        sameSignature(base, 'export function f<T, U>(a: T, b = 1): T { return a; }', 'f'),
      ).toBe(false);
      expect(
        sameSignature(base, 'export async function f<T>(a: T, b = 1): T { return a; }', 'f'),
      ).toBe(false);
      expect(sameSignature(base, 'function f<T>(a: T, b = 1): T { return a; }', 'f')).toBe(false);
      expect(
        sameSignature(base, 'export function f<T>(a: T, b = 1): T | undefined { return a; }', 'f'),
      ).toBe(false);
    });

    it('do not change when only an inferred return type changes', () => {
      expect(
        sameSignature('function f() { return 1; }', "function f() { return 'one'; }", 'f'),
      ).toBe(true);
    });

    it('change when a union is reordered as written', () => {
      expect(
        sameSignature(
          "function f(): 'a' | 'b' { return 'a'; }",
          "function f(): 'b' | 'a' { return 'a'; }",
          'f',
        ),
      ).toBe(false);
    });

    it('join overloads in source order', () => {
      const one = 'function f(a: string): void;\nfunction f(a: unknown) {}';
      const two =
        'function f(a: string): void;\nfunction f(a: number): void;\nfunction f(a: unknown) {}';

      expect(sameSignature(one, two, 'f')).toBe(false);
      expect(signature(one, 'f').split('\n')).toHaveLength(2);
    });

    it('cover methods, decorators, constructors and accessor pairs', () => {
      const base = [
        'class C {',
        '  constructor(private readonly a: A) {}',
        '  @Log() run(x: number): void { go(); }',
        '  get v(): number { return 1; }',
        '  set v(x: number) {}',
        '}',
      ].join('\n');

      expect(sameSignature(base, base.replace('go();', 'stop();'), 'C.run')).toBe(true);
      expect(sameSignature(base, base.replace('@Log() ', ''), 'C.run')).toBe(false);
      expect(sameSignature(base, base.replace('@Log() run', '@Log() private run'), 'C.run')).toBe(
        false,
      );
      expect(
        sameSignature(base, base.replace('private readonly a', 'public a'), 'C.constructor'),
      ).toBe(false);
      expect(sameSignature(base, base.replace('return 1;', 'return 2;'), 'C.v')).toBe(true);
      expect(sameSignature(base, base.replace('set v(x: number)', 'set v(x: string)'), 'C.v')).toBe(
        false,
      );
    });
  });

  describe('variables and properties', () => {
    it('ignore initializer changes, including a wrapper call around a callback', () => {
      expect(sameSignature('const x = 1;', 'const x = 2;', 'x')).toBe(true);
      expect(
        sameSignature(
          'export const h = wrap(async (e) => 1);',
          'export const h = wrap(async (e, c) => 2);',
          'h',
        ),
      ).toBe(true);
    });

    it('change with the keyword or the annotation', () => {
      expect(sameSignature('const x: number = 1;', 'const x: string = 1;', 'x')).toBe(false);
      expect(sameSignature('const x = 1;', 'let x = 1;', 'x')).toBe(false);
    });

    it('keep the head of a function initializer and drop its body', () => {
      const base = 'export const f = (a: number): number => a + 1;';

      expect(sameSignature(base, 'export const f = (a: number): number => a + 2;', 'f')).toBe(true);
      expect(sameSignature(base, 'export const f = (a: string): number => 1;', 'f')).toBe(false);
      expect(
        sameSignature(
          'const g = function (a: number) { return a; };',
          'const g = function (a: number) { return 0; };',
          'g',
        ),
      ).toBe(true);
    });

    it('split several declarators so one initializer change leaves the others alone', () => {
      expect(sameSignature('export const A = 1, B = 2;', 'export const A = 1, B = 3;', 'B')).toBe(
        true,
      );
      expect(
        sameSignature('export const A = 1, B = 2;', 'export const A = 1, B: number = 2;', 'A'),
      ).toBe(true);
    });

    it('ignore a property initializer but not its type, optionality or arrow head', () => {
      const base =
        'class C {\n  users$: Observable<User> = this.store.pipe(map((u) => u));\n  h = (e: E) => go(e);\n}';

      expect(
        sameSignature(base, base.replace('map((u) => u)', 'map((u) => u.id)'), 'C.users$'),
      ).toBe(true);
      expect(
        sameSignature(base, base.replace('Observable<User>', 'Observable<Id>'), 'C.users$'),
      ).toBe(false);
      expect(sameSignature(base, base.replace('users$:', 'users$?:'), 'C.users$')).toBe(false);
      expect(sameSignature(base, base.replace('go(e)', 'stop(e)'), 'C.h')).toBe(true);
      expect(sameSignature(base, base.replace('(e: E)', '(e: F)'), 'C.h')).toBe(false);
    });
  });

  describe('classes and type declarations', () => {
    it('give a class its heritage and index signatures but not its members', () => {
      const base = 'export class C extends B {\n  [k: string]: unknown;\n  m() { return 1; }\n}';

      expect(sameSignature(base, base.replace('return 1;', 'return 2;'), 'C')).toBe(true);
      expect(sameSignature(base, base.replace('  m() {', '  n() {}\n  m() {'), 'C')).toBe(true);
      expect(sameSignature(base, base.replace('extends B', 'extends D'), 'C')).toBe(false);
      expect(
        sameSignature(base, base.replace('[k: string]: unknown', '[k: string]: string'), 'C'),
      ).toBe(false);
    });

    it('ignore re-wrapped object and array literals in decorators and defaults', () => {
      const oneLine = [
        "@Component({ selector: 'app', imports: [A, B] })",
        'class C {',
        '  m(o = { a: 1 }) {}',
        '}',
      ].join('\n');
      const wrapped = [
        '@Component({',
        "  selector: 'app',",
        '  imports: [',
        '    A,',
        '    B,',
        '  ],',
        '})',
        'class C {',
        '  m(o = {',
        '    a: 1,',
        '  }) {}',
        '}',
      ].join('\n');

      expect(sameSignature(oneLine, wrapped, 'C')).toBe(true);
      expect(sameSignature(oneLine, wrapped, 'C.m')).toBe(true);
      expect(sameSignature(oneLine, oneLine.replace("'app'", "'web'"), 'C')).toBe(false);
    });

    it('give interfaces, type aliases and enums their whole declaration', () => {
      expect(sameSignature('interface I { a: number }', 'interface I { a: string }', 'I')).toBe(
        false,
      );
      expect(
        sameSignature('interface I {\n  a: number;\n}', 'interface I { a: number }', 'I'),
      ).toBe(true);
      expect(sameSignature('type T = { a: 1 };', 'type T = { a: 2 };', 'T')).toBe(false);
      expect(sameSignature('enum E { A }', 'enum E { A, B }', 'E')).toBe(false);
    });
  });
});
