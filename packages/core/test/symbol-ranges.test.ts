import { describe, expect, it } from 'vitest';
import { TargetSide } from '../src/pipeline/edge-targets.js';
import { headPaths } from '../src/pipeline/head-paths.js';
import { buildChangeGraph, mapHunksToSymbols, type ChangeGraph } from '../src/pipeline/index.js';
import { symbolRanges } from '../src/pipeline/symbol-ranges.js';
import { Side, type CodeRange, type SymbolRanges } from '../src/types/index.js';
import { inMemoryChange, UNREADABLE, type InMemoryChange } from './helpers/in-memory-change.js';

const TIMEOUT = 120_000;

const NG = "import { Component } from '@angular/core';";

const lines = (...text: string[]): string => [...text, ''].join('\n');

const component = (name: string, options: string, ...members: string[]): string =>
  lines(
    NG,
    '',
    `@Component({ selector: 'app-${name.toLowerCase()}', ${options} })`,
    `export class ${name} {`,
    ...members.map((member) => `  ${member}`),
    '}',
  );

const describeRange = ({ side, filePath, startLine, endLine }: CodeRange): string =>
  `${side} ${filePath} ${String(startLine)}-${String(endLine)}`;

const describeTable = (table: readonly SymbolRanges[]): Record<string, string[]> =>
  Object.fromEntries(
    table.map(({ symbol, ranges }) => [
      `${symbol.filePath}#${symbol.qualifiedName}`,
      ranges.map(describeRange),
    ]),
  );

async function graphOf(change: InMemoryChange): Promise<ChangeGraph> {
  const { projects, files } = inMemoryChange(change);
  const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });

  return buildChangeGraph({ projects, files, changes, linkedResources });
}

async function tableOf(change: InMemoryChange): Promise<SymbolRanges[]> {
  return (await graphOf(change)).symbolRanges;
}

async function rangesOf(change: InMemoryChange): Promise<Record<string, string[]>> {
  return describeTable(await tableOf(change));
}

describe('symbolRanges', { timeout: TIMEOUT }, () => {
  it('gives a modified symbol its lines on both sides, an added one on head only and a removed one on base only', async () => {
    const ranges = await rangesOf({
      base: {
        'src/a.ts': lines(
          'export function kept(): number {',
          '  return 1;',
          '}',
          '',
          'export function gone(): number {',
          '  return 2;',
          '}',
        ),
      },
      head: {
        'src/a.ts': lines(
          'export function fresh(): number {',
          '  return 3;',
          '}',
          '',
          'export function kept(): number {',
          '  const one = 1;',
          '',
          '  return one;',
          '}',
        ),
      },
    });

    expect(ranges).toEqual({
      'src/a.ts#fresh': ['head src/a.ts 1-3'],
      'src/a.ts#gone': ['base src/a.ts 5-7'],
      'src/a.ts#kept': ['base src/a.ts 1-3', 'head src/a.ts 5-9'],
    });
  });

  it('gives an unchanged caller and callee their lines on both sides, where they are on each', async () => {
    const rest = [
      'export function callee(): number {',
      '  return 1;',
      '}',
      '',
      'export function caller(): number {',
      '  return changed();',
      '}',
    ];
    const changed = (value: string): string[] => [
      'export function changed(): number {',
      `  return callee() + ${value};`,
      '}',
      '',
    ];

    expect(
      await rangesOf({
        base: { 'src/a.ts': lines(...changed('1'), ...rest) },
        head: { 'src/a.ts': lines("import './setup';", '', ...changed('2'), ...rest) },
      }),
    ).toEqual({
      'src/a.ts#callee': ['base src/a.ts 5-7', 'head src/a.ts 7-9'],
      'src/a.ts#caller': ['base src/a.ts 9-11', 'head src/a.ts 11-13'],
      'src/a.ts#changed': ['base src/a.ts 1-3', 'head src/a.ts 3-5'],
    });
  });

  it('joins overloads on neighboring lines, and keeps a getter and a setter with code between them apart', async () => {
    const text = (value: string): string =>
      lines(
        'export function pick(from: string): string;',
        'export function pick(from: number): number;',
        'export function pick(from: unknown): unknown {',
        `  return from ?? ${value};`,
        '}',
        '',
        'export class Box {',
        '  get size(): number {',
        `    return ${value};`,
        '  }',
        '',
        '  other = 1;',
        '',
        '  set size(to: number) {',
        `    console.log(to, ${value});`,
        '  }',
        '}',
      );
    const ranges = await rangesOf({
      base: { 'src/a.ts': text('1') },
      head: { 'src/a.ts': text('2') },
    });

    expect(ranges['src/a.ts#pick']).toEqual(['base src/a.ts 1-5', 'head src/a.ts 1-5']);
    expect(ranges['src/a.ts#Box.size']).toEqual([
      'base src/a.ts 8-10',
      'base src/a.ts 14-16',
      'head src/a.ts 8-10',
      'head src/a.ts 14-16',
    ]);
  });

  it('keeps two places with one line between them apart', async () => {
    const text = (value: string): string =>
      lines(
        'export function pick(from: string): string;',
        '',
        'export function pick(from: unknown): unknown {',
        `  return from ?? ${value};`,
        '}',
      );

    expect(
      await rangesOf({ base: { 'src/a.ts': text('1') }, head: { 'src/a.ts': text('2') } }),
    ).toEqual({
      'src/a.ts#pick': [
        'base src/a.ts 1-1',
        'base src/a.ts 3-5',
        'head src/a.ts 1-1',
        'head src/a.ts 3-5',
      ],
    });
  });

  it('ends on the file’s last line when the code runs to the end of the file, as an unclosed string does', async () => {
    expect(
      await rangesOf({
        base: { 'src/a.ts': 'export const a = `one\n' },
        head: { 'src/a.ts': 'export const a = `one\ntwo\n' },
      }),
    ).toEqual({ 'src/a.ts#a': ['base src/a.ts 1-1', 'head src/a.ts 1-2'] });
  });

  it('counts a doc comment as part of its symbol, and a class’s members as part of the class', async () => {
    const text = (name: string): string =>
      lines(
        '/** A box. */',
        `export class Box implements ${name} {`,
        '  /** How big it is. */',
        `  size = '${name}';`,
        '}',
        '',
        'interface Small {}',
        'interface Large {}',
      );
    const ranges = await rangesOf({
      base: { 'src/a.ts': text('Small') },
      head: { 'src/a.ts': text('Large') },
    });

    expect(ranges['src/a.ts#Box']).toEqual(['base src/a.ts 1-5', 'head src/a.ts 1-5']);
    expect(ranges['src/a.ts#Box.size']).toEqual(['base src/a.ts 3-4', 'head src/a.ts 3-4']);
  });

  it('lists every place a file’s loose top-level code is in', async () => {
    const text = (value: string): string =>
      lines(
        `console.log(${value});`,
        "console.log('next line');",
        '',
        'export function between(): void {}',
        '',
        `if (${value} > 0) {`,
        "  console.log('last');",
        '}',
      );

    expect(
      await rangesOf({ base: { 'src/a.ts': text('1') }, head: { 'src/a.ts': text('2') } }),
    ).toEqual({
      'src/a.ts#<module>': [
        'base src/a.ts 1-2',
        'base src/a.ts 6-8',
        'head src/a.ts 1-2',
        'head src/a.ts 6-8',
      ],
    });
  });

  it('gives a linked template and styles file all their lines, a final newline not starting another', async () => {
    const card = component(
      'Card',
      "templateUrl: './card.html', styleUrls: ['./b.css', './a.css', './empty.css']",
      "name = '';",
    );

    expect(
      await rangesOf({
        base: {
          'src/card.ts': card,
          'src/card.html': '<b>{{ name }}</b>\n',
          'src/a.css': 'a {}\n',
          'src/b.css': 'b {}',
          'src/empty.css': '',
        },
        head: {
          'src/card.ts': card,
          'src/card.html': '<b>{{ name }}</b>\n<i></i>\n',
          'src/a.css': 'a {}\n\n',
          'src/b.css': 'b {}\ni {}',
          'src/empty.css': '',
        },
      }),
    ).toEqual({
      'src/card.ts#Card': ['base src/card.ts 3-6', 'head src/card.ts 3-6'],
      'src/card.ts#Card.<styles>': [
        'base src/a.css 1-1',
        'base src/b.css 1-1',
        'base src/empty.css 1-1',
        'head src/a.css 1-2',
        'head src/b.css 1-2',
        'head src/empty.css 1-1',
      ],
      'src/card.ts#Card.<template>': ['base src/card.html 1-1', 'head src/card.html 1-2'],
      'src/card.ts#Card.name': ['base src/card.ts 5-5', 'head src/card.ts 5-5'],
    });
  });

  it('gives a template several classes link its file’s lines, on both sides also when a second class starts or stops linking it', async () => {
    const own = component('Card', "templateUrl: './card.html'");
    const other = component('Panel', "templateUrl: './card.html'");
    const apart = component('Panel', "template: ''");
    const before = { 'src/card.ts': own, 'src/card.html': '<b></b>\n' };
    const after = { 'src/card.ts': own, 'src/card.html': '<b></b>\n<i></i>\n' };
    const linked = ['base src/card.html 1-1', 'head src/card.html 1-2'];
    const shared = await rangesOf({
      base: { ...before, 'src/panel.ts': other },
      head: { ...after, 'src/panel.ts': other },
    });
    const starts = await rangesOf({
      base: { ...before, 'src/panel.ts': apart },
      head: { ...after, 'src/panel.ts': other },
    });
    const stops = await rangesOf({
      base: { ...before, 'src/panel.ts': other },
      head: { ...after, 'src/panel.ts': apart },
    });

    expect(shared['src/card.html#<template>']).toEqual(linked);
    expect(starts['src/card.html#<template>']).toEqual(linked);
    expect(stops['src/card.ts#Card.<template>']).toEqual(linked);
  });

  it('follows a template that a second class starts linking through a rename of the template or of its first class', async () => {
    const card = (url: string): string => component('Card', `templateUrl: '${url}'`);
    const panel = (options: string): string => component('Panel', options);
    const template = await rangesOf({
      base: {
        'src/card.ts': card('./old.html'),
        'src/panel.ts': panel("template: ''"),
        'src/old.html': '<b></b>\n',
      },
      head: {
        'src/card.ts': card('./new.html'),
        'src/panel.ts': panel("templateUrl: './new.html'"),
        'src/new.html': '<b></b>\n<i></i>\n',
      },
      renames: { 'src/old.html': 'src/new.html' },
    });
    const firstClass = await rangesOf({
      base: {
        'src/old.ts': card('./card.html'),
        'src/panel.ts': panel("template: ''"),
        'src/card.html': '<b></b>\n',
      },
      head: {
        'src/new.ts': card('./card.html'),
        'src/panel.ts': panel("templateUrl: './card.html'"),
        'src/card.html': '<b></b>\n<i></i>\n',
      },
      renames: { 'src/old.ts': 'src/new.ts' },
    });

    expect(template['src/new.html#<template>']).toEqual([
      'base src/old.html 1-1',
      'head src/new.html 1-2',
    ]);
    expect(firstClass['src/card.html#<template>']).toEqual([
      'base src/card.html 1-1',
      'head src/card.html 1-2',
    ]);
  });

  it('gives a template file that another class takes over its lines under each class on that class’s side only', async () => {
    const card = (url: string): string => component('Card', `templateUrl: '${url}'`);
    const panel = (url: string): string => component('Panel', `templateUrl: '${url}'`);

    expect(
      await rangesOf({
        base: {
          'src/card.ts': card('./x.html'),
          'src/panel.ts': panel('./y.html'),
          'src/x.html': '<b></b>\n',
          'src/y.html': '<i></i>\n',
        },
        head: {
          'src/card.ts': card('./y.html'),
          'src/panel.ts': panel('./x.html'),
          'src/x.html': '<b></b>\n<b></b>\n',
          'src/y.html': '<i></i>\n<i></i>\n<i></i>\n',
        },
      }),
    ).toMatchObject({
      'src/card.ts#Card.<template>': ['base src/x.html 1-1', 'head src/y.html 1-3'],
      'src/panel.ts#Panel.<template>': ['base src/y.html 1-1', 'head src/x.html 1-2'],
    });
  });

  it('has no entry for an inline template: its lines are in its class’s', async () => {
    const card = (text: string): string =>
      component('Card', `template: \`\n<b>{{ name }}</b>\n${text}\``, "name = '';");

    expect(
      await rangesOf({
        base: { 'src/card.ts': card('') },
        head: { 'src/card.ts': card('<i></i>') },
      }),
    ).toEqual({
      'src/card.ts#Card': ['base src/card.ts 3-8', 'head src/card.ts 3-8'],
      'src/card.ts#Card.name': ['base src/card.ts 7-7', 'head src/card.ts 7-7'],
    });
  });

  it('gives each side its own path in a renamed file, for code and linked files, changed or not', async () => {
    const card = (url: string, value: string): string =>
      lines(
        component('Card', `templateUrl: '${url}'`, 'name = kept();').trimEnd(),
        '',
        'export function kept(): string {',
        `  return '${value}';`,
        '}',
        '',
        'export function still(): string {',
        '  return kept();',
        '}',
      );

    expect(
      await rangesOf({
        base: { 'src/old.ts': card('./old.html', '1'), 'src/old.html': '<b>{{ name }}</b>\n' },
        head: {
          'src/new.ts': card('./new.html', '2'),
          'src/new.html': '<b>{{ name }}</b>\n<i></i>\n',
        },
        renames: { 'src/old.ts': 'src/new.ts', 'src/old.html': 'src/new.html' },
      }),
    ).toEqual({
      'src/new.ts#Card': ['base src/old.ts 3-6', 'head src/new.ts 3-6'],
      'src/new.ts#Card.<template>': ['base src/old.html 1-1', 'head src/new.html 1-2'],
      'src/new.ts#Card.name': ['base src/old.ts 5-5', 'head src/new.ts 5-5'],
      'src/new.ts#kept': ['base src/old.ts 8-10', 'head src/new.ts 8-10'],
      'src/new.ts#still': ['base src/old.ts 12-14', 'head src/new.ts 12-14'],
    });
  });

  it('gives no base lines to a new file in the place of one that was renamed away', async () => {
    const text = (value: string): string =>
      lines('export function same(): number {', `  return ${value};`, '}');

    expect(
      await rangesOf({
        base: { 'src/a.ts': text('1') },
        head: { 'src/b.ts': text('2'), 'src/a.ts': lines('', '', text('3').trimEnd()) },
        renames: { 'src/a.ts': 'src/b.ts' },
      }),
    ).toEqual({
      'src/a.ts#same': ['head src/a.ts 3-5'],
      'src/b.ts#same': ['base src/a.ts 1-3', 'head src/b.ts 1-3'],
    });
  });

  it('gives the symbols of a deleted file their lines also when another file was renamed to its path', async () => {
    expect(
      await rangesOf({
        base: {
          'src/a.ts': 'export const moved = 1;\n',
          'src/b.ts': '\nexport const gone = 1;\n',
        },
        head: { 'src/b.ts': '\n\nexport const moved = 2;\n' },
        renames: { 'src/a.ts': 'src/b.ts' },
      }),
    ).toEqual({
      'src/b.ts#gone': ['base src/b.ts 2-2'],
      'src/b.ts#moved': ['base src/a.ts 1-1', 'head src/b.ts 3-3'],
    });
  });

  it.each([{ ignoresCase: false }, { ignoresCase: true }])(
    'keeps two paths that differ only in letter case apart, with ignoresCase $ignoresCase',
    async ({ ignoresCase }) => {
      const button = (value: string): string =>
        lines('export function button(): string {', `  return '${value}';`, '}');
      const base = { 'src/button.ts': button('old') };

      expect(
        await rangesOf({
          base,
          head: { 'src/Button.ts': button('new') },
          renames: { 'src/button.ts': 'src/Button.ts' },
          ignoresCase,
        }),
      ).toEqual({ 'src/Button.ts#button': ['base src/button.ts 1-3', 'head src/Button.ts 1-3'] });
      expect(
        await rangesOf({ base, head: { 'src/Button.ts': `\n${button('new')}` }, ignoresCase }),
      ).toEqual({
        'src/Button.ts#button': ['head src/Button.ts 2-4'],
        'src/button.ts#button': ['base src/button.ts 1-3'],
      });
    },
  );

  it('gives a new styles file no lines of a deleted one, though one class links both', async () => {
    const card = (url: string): string => component('Card', `template: '', styleUrl: '${url}'`);

    expect(
      await rangesOf({
        base: {
          'src/card.ts': card('./old.css'),
          'src/panel.ts': component('Panel', "template: ''"),
          'src/old.css': 'a {}\nb {}\n',
        },
        head: {
          'src/card.ts': card('./new.css'),
          'src/panel.ts': component('Panel', "template: '', styleUrl: './new.css'"),
          'src/new.css': 'c {}\nd {}\ne {}\n',
        },
      }),
    ).toMatchObject({
      'src/card.ts#Card.<styles>': ['base src/old.css 1-2'],
      'src/new.css#<styles>': ['head src/new.css 1-3'],
    });
  });

  it('lists a symbol with no known line with an empty list: a file of typedefs only, and a linked file that can’t be read', async () => {
    const read = (value: string): string =>
      lines(
        "import type { User } from './types.js';",
        '',
        'export function read(user: User): string {',
        `  return user.id + '${value}';`,
        '}',
      );
    const types = '/** @typedef {{ id: string }} User */\nexport {};\n';
    const card = component('Card', "templateUrl: './caf\u00e9.html'", 'open(): void {}');
    const decomposed = { 'src/cafe\u0301.html': UNREADABLE };

    expect(
      await rangesOf({
        base: { 'src/types.js': types, 'src/a.ts': read('1') },
        head: { 'src/types.js': types, 'src/a.ts': read('2') },
        compilerOptions: { allowJs: true },
      }),
    ).toEqual({
      'src/a.ts#read': ['base src/a.ts 3-5', 'head src/a.ts 3-5'],
      'src/types.js#<module>': [],
    });
    expect(
      await rangesOf({
        base: { 'src/card.ts': card, ...decomposed },
        head: { 'src/card.ts': card.replace('app-card', 'app-other'), ...decomposed },
      }),
    ).toMatchObject({ 'src/card.ts#Card.<template>': [] });
  });

  it('warns that a linked file could not be read, by its head-side path and with its sides, as its lines are not known', async () => {
    const card = (url: string): string => component('Card', `template: '', styleUrl: '${url}'`);
    const graph = await graphOf({
      base: { 'src/card.ts': card('./old.css'), 'src/old.css': `${UNREADABLE}\na {}\n` },
      head: { 'src/card.ts': card('./new.css'), 'src/new.css': `${UNREADABLE}\nb {}\n` },
      renames: { 'src/old.css': 'src/new.css' },
    });

    expect(describeTable(graph.symbolRanges)).toMatchObject({ 'src/card.ts#Card.<styles>': [] });
    expect(graph.warnings).toEqual([
      'src/new.css: could not be read (EACCES), so its lines are not known (base and head)',
    ]);
  });

  it('gives a linked file its lines under its stored name when the link writes another Unicode form of it', async () => {
    const card = component('Card', "templateUrl: './caf\u00e9.html'", 'open(): void {}');
    const template = { 'src/cafe\u0301.html': '<b (click)="open()">\n</b>\n' };

    expect(
      await rangesOf({
        base: { 'src/card.ts': card, ...template },
        head: { 'src/card.ts': card.replace('app-card', 'app-other'), ...template },
      }),
    ).toMatchObject({
      'src/card.ts#Card.<template>': [
        'base src/cafe\u0301.html 1-2',
        'head src/cafe\u0301.html 1-2',
      ],
    });
  });

  it('counts lines at `\\n` only, so CRLF and a lone `\\r` change nothing', async () => {
    const text = (value: string): string =>
      lines(
        "export const first = 'a';",
        '',
        'export function second(): number {',
        `  return ${value};`,
        '}',
      );
    const expected = {
      'src/a.ts#second': ['base src/a.ts 3-5', 'head src/a.ts 3-5'],
    };
    const crlf = (value: string): string => text(value).replace(/\n/g, '\r\n');
    const loneReturn = (value: string): string => text(value).replace("'a';", "'a';\r// b\r// c");

    for (const written of [text, crlf, loneReturn]) {
      expect(
        await rangesOf({ base: { 'src/a.ts': written('1') }, head: { 'src/a.ts': written('2') } }),
      ).toEqual(expected);
    }
  });

  it('lists a symbol that is both removed and added once, with its lines on both sides', async () => {
    const base = { 'src/a.ts': 'export function same(): number {\n  return 1;\n}\n' };
    const head = { 'src/a.ts': '\nexport function same(): number {\n  return 2;\n}\n' };
    const { projects } = inMemoryChange({ base, head });
    const files = [
      ...inMemoryChange({ base, head: {} }).files,
      ...inMemoryChange({ base: {}, head }).files,
    ];
    const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });
    const graph = await buildChangeGraph({ projects, files, changes, linkedResources });

    expect(changes.map(({ change }) => change)).toEqual(['removed', 'added']);
    expect(describeTable(graph.symbolRanges)).toEqual({
      'src/a.ts#same': ['base src/a.ts 1-3', 'head src/a.ts 2-4'],
    });
  });

  it('gives the same table whatever order the symbols, files and links come in', async () => {
    const card = (value: string): string =>
      component(
        'Card',
        "templateUrl: './b.html', styleUrls: ['./b.css', './a.css']",
        `n = ${value};`,
      );
    const { projects, files } = inMemoryChange({
      base: {
        'src/b.ts': card('1'),
        'src/b.html': '<b>{{ n }}</b>\n',
        'src/a.css': 'a {}\n',
        'src/b.css': 'b {}\n',
        'src/a.ts': 'export const a = 1;\n',
      },
      head: {
        'src/b.ts': card('2'),
        'src/b.html': '<b>{{ n }}</b>\n<i></i>\n',
        'src/a.css': 'a { b: c }\n',
        'src/b.css': 'b { b: c }\n',
        'src/a.ts': 'export const a = 2;\n',
      },
    });
    const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });

    const table = (reverse: boolean): SymbolRanges[] => {
      const ordered = <Item>(items: readonly Item[]): Item[] =>
        reverse ? [...items].reverse() : [...items];

      return symbolRanges(ordered(changes.map(({ symbol }) => symbol)), {
        sides: {
          [Side.base]: new TargetSide(projects.base, headPaths(files)),
          [Side.head]: new TargetSide(projects.head, (path) => path),
        },
        linkedResources: {
          base: ordered(linkedResources.base),
          head: ordered(linkedResources.head),
        },
        files: ordered(files),
      }).table;
    };

    expect(Object.keys(describeTable(table(false)))).toEqual([
      'src/a.ts#a',
      'src/b.ts#Card.<styles>',
      'src/b.ts#Card.<template>',
      'src/b.ts#Card.n',
    ]);
    expect(table(true)).toEqual(table(false));
  });

  it('throws when a symbol has no code on either side', () => {
    const { projects } = inMemoryChange({
      base: {},
      head: { 'src/a.ts': 'export const a = 1;\n' },
    });
    const side = new TargetSide(projects.head, (path) => path);

    expect(() =>
      symbolRanges([{ repoId: 'repo', filePath: 'src/a.ts', qualifiedName: 'b' }], {
        sides: { [Side.base]: new TargetSide(projects.base, (path) => path), [Side.head]: side },
        linkedResources: { base: [], head: [] },
        files: [],
      }),
    ).toThrow('symbolRanges: src/a.ts#b has no code on either side (pipeline bug)');
  });
});
