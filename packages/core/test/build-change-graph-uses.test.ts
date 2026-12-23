import { describe, expect, it } from 'vitest';
import { readInlineTemplate } from '../src/pipeline/angular-resource-links.js';
import { readTemplateBindings } from '../src/pipeline/angular-template-bindings.js';
import { TargetSide } from '../src/pipeline/edge-targets.js';
import { callSites, edgeUsesOf, sortedUniqueUses } from '../src/pipeline/graph-positions.js';
import { headPaths } from '../src/pipeline/head-paths.js';
import { buildChangeGraph, mapHunksToSymbols, type ChangeGraph } from '../src/pipeline/index.js';
import { TemplateLinks } from '../src/pipeline/template-edges.js';
import {
  ChangeKind,
  changedLineNumbers,
  EdgeKind,
  Side,
  type Edge,
  type EdgeUse,
  type FileDiff,
} from '../src/types/index.js';
import { compareCodePoints } from '../src/util/index.js';
import { inMemoryChange, type Files, type InMemoryChange } from './helpers/in-memory-change.js';
import { graphFixture } from './helpers/map-fixture.js';

const FIXTURE_TIMEOUT = 60_000;

function describeEdge(edge: Edge): string {
  const from = `${edge.from.filePath}#${edge.from.qualifiedName}`;

  return edge.resolved
    ? `${from} ${edge.kind} ${edge.to.qualifiedName}`
    : `${from} ${edge.kind} ? ${edge.toHint} (${edge.reason})`;
}

function describeUse(use: Pick<EdgeUse, 'start' | 'end'> & Partial<EdgeUse>): string {
  const side = use.side === undefined ? '' : `${use.side} `;
  const file = use.filePath === undefined ? '' : `${use.filePath} `;
  const exact = use.exact === false ? ' not exact' : '';

  return `${side}${file}${String(use.start.line)}:${String(use.start.column)}-${String(use.end.line)}:${String(use.end.column)}${exact}`;
}

function describeUses(graph: ChangeGraph): string[] {
  return graph.edgeUses.map(
    ({ edge, uses }) => `${describeEdge(edge)}: ${uses.map(describeUse).join(', ')}`,
  );
}

function usesFrom(graph: ChangeGraph, qualifiedName: string): string[] {
  return describeUses({
    ...graph,
    edgeUses: graph.edgeUses.filter(({ edge }) => edge.from.qualifiedName === qualifiedName),
  });
}

async function changeGraph(
  projects: ReturnType<typeof inMemoryChange>['projects'],
  files: FileDiff[],
): Promise<ChangeGraph> {
  const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });

  return buildChangeGraph({ projects, files, changes, linkedResources });
}

async function graphOf(change: InMemoryChange): Promise<ChangeGraph> {
  const { projects, files } = inMemoryChange(change);

  return changeGraph(projects, files);
}

const lines = (...text: string[]): string => [...text, ''].join('\n');

const crlf = (files: Files): Record<string, string> =>
  Object.fromEntries(
    Object.entries(files).map(([path, text]) => [path, text.replace(/\n/g, '\r\n')]),
  );

describe('buildChangeGraph: edge uses', () => {
  it('lists every use of a link, each with its side, start and end', async () => {
    const lib = lines(
      'export function b(): number {',
      '  return 1;',
      '}',
      '',
      'export class Box {}',
    );
    const graph = await graphOf({
      base: {
        'src/lib.ts': lib,
        'src/main.ts': lines(
          "import { b, Box } from './lib';",
          '',
          'export function main(): Box {',
          '  return {};',
          '}',
        ),
      },
      head: {
        'src/lib.ts': lib,
        'src/main.ts': lines(
          "import { b, Box } from './lib';",
          '',
          'export function main(): Box {',
          '  const first = b();',
          '  const second = first + b();',
          '  return new Box();',
          '}',
        ),
      },
    });

    expect(describeUses(graph)).toEqual([
      'src/main.ts#main call Box: head 6:13-6:16',
      'src/main.ts#main type-usage Box: head 3:24-3:27',
      'src/main.ts#main call b: head 4:16-4:17, head 5:25-5:26',
    ]);
  });

  it('lists the uses of every link on a path through unchanged code, starting in the parent step’s code', async () => {
    const u = lines(
      "import { c } from './c';",
      '',
      'export function u1(): number {',
      '  return u2();',
      '}',
      '',
      'export function u2(): number {',
      '  return c();',
      '}',
    );
    const a = (body: string): string =>
      lines("import { u1 } from './u';", '', 'export function a(): number {', body, '}');
    const c = (value: number): string =>
      lines('export function c(): number {', `  return ${String(value)};`, '}');
    const graph = await graphOf({
      base: { 'src/a.ts': a('  return u1();'), 'src/u.ts': u, 'src/c.ts': c(1) },
      head: { 'src/a.ts': a('  return u1() + 1;'), 'src/u.ts': u, 'src/c.ts': c(2) },
    });

    expect(graph.edges.map(describeEdge)).toEqual(['src/a.ts#a call u1', 'src/u.ts#u2 call c']);
    expect(graph.context.edges.map(describeEdge)).toEqual(['src/u.ts#u1 call u2']);
    expect(describeUses(graph)).toEqual([
      'src/a.ts#a call u1: head 4:9-4:11',
      'src/u.ts#u1 call u2: head 4:9-4:11',
      'src/u.ts#u2 call c: head 8:9-8:10',
    ]);
  });

  it('lists every place a gap occurs, in the same form as a link’s uses', async () => {
    const unchanged = {
      'src/logger.ts': lines('export interface Logger {', '  log(message: string): void;', '}'),
      'src/service.ts': lines('export class Service {', '  limit = 1;', '}'),
    };
    const orders = (...body: string[]): string =>
      lines(
        "import type { Logger } from './logger';",
        "import type { Service } from './service';",
        '',
        'export class Orders {',
        '  constructor(private readonly logger: Logger) {}',
        '',
        '  place(service: Service, key: keyof Service): unknown {',
        ...body,
        '  }',
        '}',
      );
    const graph = await graphOf({
      base: { ...unchanged, 'src/orders.ts': orders('    return service;') },
      head: {
        ...unchanged,
        'src/orders.ts': orders(
          "    this.logger.log('placed');",
          "    this.logger.log('done');",
          '    return service[key];',
        ),
      },
    });

    expect(describeUses(graph).filter((entry) => entry.includes(' ? '))).toEqual([
      'src/orders.ts#Orders.place reference ? service[key] (dynamic-property-access): head 10:19-10:22',
      'src/orders.ts#Orders.place call ? this.logger.log(...) (interface-member): head 8:16-8:19, head 9:16-9:19',
    ]);
  });

  it('lists only head uses for a link used in head code, and base uses for one used only in base code', async () => {
    const graph = await graphOf({
      base: {
        'src/gone.ts': lines('export function gone(): void {}', 'export function keep(): void {}'),
        'src/caller.ts': lines(
          "import { gone, keep } from './gone';",
          '',
          'export function caller(): void {',
          '  gone();',
          '  keep();',
          '  keep();',
          '}',
        ),
      },
      head: {
        'src/gone.ts': lines('export function keep(): void {}'),
        'src/caller.ts': lines(
          "import { keep } from './gone';",
          '',
          'export function caller(): void {',
          '  keep();',
          '}',
        ),
      },
    });

    expect(usesFrom(graph, 'caller')).toEqual([
      'src/caller.ts#caller call gone: base 4:2-4:6',
      'src/caller.ts#caller call keep: head 4:2-4:6',
    ]);
  });

  it('lists head uses for a link both walks of a removed-and-added symbol find, and base uses for one only its base walk finds', async () => {
    const lib = lines('export function keep(): void {}', 'export function old(): void {}');
    const before = lines(
      "import { keep, old } from './lib';",
      '',
      'export function target(): void {',
      '  old();',
      '  keep();',
      '}',
    );
    const after = lines(
      "import { keep } from './lib';",
      '',
      'export function target(): void {',
      '  keep();',
      '}',
    );
    const { projects } = inMemoryChange({
      base: { 'src/lib.ts': lib, 'src/target.ts': before },
      head: { 'src/lib.ts': lib, 'src/target.ts': after },
    });
    const deleted = inMemoryChange({ base: { 'src/target.ts': before }, head: {} }).files;
    const added = inMemoryChange({ base: {}, head: { 'src/target.ts': after } }).files;
    const files = [...deleted, ...added];
    const { changes } = await mapHunksToSymbols({ projects, files });

    expect(changes.map((change) => change.change)).toEqual([ChangeKind.removed, ChangeKind.added]);
    expect(usesFrom(await changeGraph(projects, files), 'target')).toEqual([
      'src/target.ts#target call keep: head 4:2-4:6',
      'src/target.ts#target call old: base 4:2-4:5',
    ]);
  });

  it('lists a removed symbol’s uses in the old code though a new file differs only in letter case, where the file system ignores case', async () => {
    const target = (...above: string[]): string =>
      lines(
        "import { keep } from './lib';",
        ...above,
        'export function target(): void {',
        '  keep();',
        '}',
      );
    const lib = { 'src/lib.ts': lines('export function keep(): void {}') };
    const graph = await graphOf({
      base: { ...lib, 'src/target.ts': target() },
      head: { ...lib, 'src/Target.ts': target('', '') },
      ignoresCase: true,
    });

    expect(usesFrom(graph, 'target')).toEqual([
      'src/Target.ts#target call keep: head 5:2-5:6',
      'src/target.ts#target call keep: base 3:2-3:6',
    ]);
  });

  it('lets the hunks alone show that a link’s use is on an unchanged line, and still lists the link', async () => {
    const lib = lines('export function b(): number {', '  return 1;', '}');
    const main = (value: number): string =>
      lines(
        "import { b } from './lib';",
        '',
        'export function main(): number {',
        '  const first = b();',
        `  return first + ${String(value)};`,
        '}',
      );
    const { projects, files } = inMemoryChange({
      base: { 'src/lib.ts': lib, 'src/main.ts': main(1) },
      head: { 'src/lib.ts': lib, 'src/main.ts': main(2) },
    });
    const graph = await changeGraph(projects, files);
    const changedOnHead = files
      .filter((file) => file.newPath === 'src/main.ts')
      .flatMap((file) => file.hunks.flatMap((hunk) => changedLineNumbers(hunk).head));
    const use = graph.edgeUses.find(({ edge }) => edge.resolved && edge.to.qualifiedName === 'b')
      ?.uses[0];

    expect(graph.edges.map(describeEdge)).toContain('src/main.ts#main call b');
    expect(use === undefined ? undefined : describeUse(use)).toBe('head 4:16-4:17');
    expect(changedOnHead).toEqual([5]);
    expect(changedOnHead).not.toContain(use?.start.line);
  });

  it(
    'gives every edge of the angular-templates fixture one entry: template, inline and class–template uses, and none for the shared template’s links back to SummaryA and SummaryB',
    async () => {
      const { graph } = await graphFixture('angular-templates', {
        repo: { installed: 'installed' },
      });
      const orders = 'src/app/orders/orders.component.ts';
      const profile = 'src/app/profile/profile.component.ts';
      const byKey = (keys: string[]): string[] => [...keys].sort(compareCodePoints);

      expect([...graph.edges, ...graph.context.edges].map(describeEdge)).toEqual(
        expect.arrayContaining([
          'src/app/badge/badge.component.ts#Badge reference Badge.label',
          'src/app/badge/badge.component.ts#Badge call Badge.toggle',
          'src/app/legacy/legacy.component.ts#Legacy reference Legacy.<template>',
          'src/app/legacy/legacy.component.ts#Legacy.<template> call Legacy.reload',
          `${orders}#OrdersComponent reference OrdersComponent.<template>`,
          `${orders}#OrdersComponent.<template> call BaseList.refresh`,
          `${orders}#OrdersComponent.<template> reference OrdersComponent.open`,
          `${orders}#OrdersComponent.<template> reference OrdersComponent.orders`,
          `${orders}#OrdersComponent.<template> call OrdersComponent.save`,
          `${orders}#OrdersComponent.<template> call OrdersComponent.select`,
          `${profile}#Profile reference Profile.<template>`,
          `${profile}#Profile.<template> call Profile.save`,
          'src/app/shared/summary.html#<template> reference SummaryA',
          'src/app/shared/summary.html#<template> call SummaryA.close',
          'src/app/shared/summary.html#<template> reference SummaryA.title',
          'src/app/shared/summary.html#<template> reference SummaryB',
          'src/app/shared/summary.html#<template> reference SummaryB.title',
          'src/app/shared/summary.html#<template> call ? src/app/shared/summary-b.component.ts#SummaryB: close(...) (template-member)',
        ]),
      );
      expect(byKey(graph.edgeUses.map(({ edge }) => describeEdge(edge)))).toEqual(
        byKey([...graph.edges, ...graph.context.edges].map(describeEdge)),
      );
      expect(describeUses(graph)).toEqual(
        expect.arrayContaining([
          `${orders}#OrdersComponent.<template> call OrdersComponent.save: head src/app/orders/orders.component.html 4:17-4:21`,
          'src/app/badge/badge.component.ts#Badge call Badge.toggle: head 3:62-3:68',
          'src/app/legacy/legacy.component.ts#Legacy reference Legacy.<template>: base 3:50-3:75',
          'src/app/legacy/legacy.component.ts#Legacy.<template> call Legacy.reload: base src/app/legacy/legacy.component.html 1:17-1:23',
          'src/app/shared/summary.html#<template> reference SummaryA: ',
          'src/app/shared/summary.html#<template> reference SummaryB: ',
        ]),
      );
    },
    FIXTURE_TIMEOUT * 2,
  );

  it(
    'links `<Card />` and `<Card>…</Card>` to the component and lists every use, the closing tag included',
    async () => {
      const loaderWarnings: string[] = [];
      const { result, graph } = await graphFixture('react-components', {
        repo: { installed: 'installed' },
        inspect: (projects) => loaderWarnings.push(...projects.warnings),
      });

      expect([...loaderWarnings, ...result.warnings, ...graph.warnings]).toEqual([]);
      expect([...graph.edges, ...graph.context.edges].map(describeEdge)).toEqual([
        'src/card.tsx#Card type-usage CardProps',
        'src/layout.tsx#Layout reference Panel',
        'src/page.tsx#Page reference Card',
        'src/panel.tsx#Panel type-usage PanelProps',
      ]);
      expect(describeUses(graph)).toEqual([
        'src/card.tsx#Card type-usage CardProps: head 8:42-8:51',
        'src/layout.tsx#Layout reference Panel: head 6:7-6:12',
        'src/page.tsx#Page reference Card: head 6:7-6:11, head 7:7-7:11, head 9:8-9:12',
        'src/panel.tsx#Panel type-usage PanelProps: head 5:33-5:43',
      ]);
    },
    FIXTURE_TIMEOUT,
  );

  it('gives identical uses for LF and CRLF, counting lines at \\n only', async () => {
    const lib = lines(
      'export function b(): number {',
      '  return 1;',
      '}',
      '',
      'export function c(): number {',
      '  return 2;',
      '}',
    );
    const main = (...body: string[]): string =>
      lines("import { b, c } from './lib';", '', 'export function main(): number {', ...body, '}');
    const change: InMemoryChange = {
      base: { 'src/lib.ts': lib, 'src/main.ts': main('  return 0;') },
      head: {
        'src/lib.ts': lib,
        'src/main.ts': main(
          '  const first = (',
          '    b',
          '  )();',
          "  const text = '\u2028' + `\r` + String(c());",
          '  return first + text.length;',
        ),
      },
    };
    const lf = await graphOf(change);
    const converted = await graphOf({ base: crlf(change.base), head: crlf(change.head) });

    expect(describeUses(lf)).toEqual([
      'src/main.ts#main call b: head 4:16-6:3',
      'src/main.ts#main call c: head 7:34-7:35',
    ]);
    expect(converted.edgeUses).toEqual(lf.edgeUses);
  });

  it('lists a use the walk visits twice once', async () => {
    const compute = lines('export function compute(): number {', '  return 2;', '}');
    const graph = await graphOf({
      base: {
        'src/compute.ts': compute,
        'src/constants.ts': lines(
          "import { compute } from './compute';",
          '',
          'export const A = 1;',
        ),
      },
      head: {
        'src/compute.ts': compute,
        'src/constants.ts': lines(
          "import { compute } from './compute';",
          '',
          'export const A = 1; compute();',
        ),
      },
    });

    expect(usesFrom(graph, '<module>')).toEqual([
      'src/constants.ts#<module> call compute: head 3:20-3:27',
    ]);
  });

  it('sorts uses by start, then end, whatever order the walk finds them in', async () => {
    const base = lines('export class Base {}');
    const box = (heritage: string): string =>
      lines("import { Base } from './base';", '', `export class Box<T extends Base>${heritage} {}`);
    const graph = await graphOf({
      base: { 'src/base.ts': base, 'src/box.ts': box('') },
      head: { 'src/base.ts': base, 'src/box.ts': box(' extends Base') },
    });

    expect(usesFrom(graph, 'Box')).toEqual([
      'src/box.ts#Box type-usage Base: head 3:27-3:31, head 3:41-3:45',
    ]);
  });

  it('gives a callee with no name, in code that does not parse, the whole callee as its use', async () => {
    const main = (body: string): string =>
      lines('declare const foo: { run(): void };', '', 'export function main(): void {', body, '}');
    const graph = await graphOf({
      base: { 'src/main.ts': main('  foo.run();') },
      head: { 'src/main.ts': main('  foo.();') },
    });

    expect(describeUses(graph)).toEqual([
      'src/main.ts#main reference foo: head 4:2-4:5',
      'src/main.ts#main call ? foo.(...) (no-symbol): head 4:2-4:6',
    ]);
  });

  it('keeps an empty use where a type’s name is missing, in code that does not parse', async () => {
    const graph = await graphOf({
      base: { 'src/main.ts': lines('export const K = 0;') },
      head: { 'src/main.ts': lines('export const K = <>;') },
    });

    expect(describeUses(graph)).toEqual([
      'src/main.ts#K type-usage ?  (no-symbol): head 1:18-1:18',
    ]);
  });

  it('keeps a use only the shared-line walk finds', async () => {
    const compute = lines('export function compute(): number {', '  return 2;', '}');
    const constants = (value: string): string =>
      lines("import { compute } from './compute';", '', `export const A = 1, B = ${value};`);
    const graph = await graphOf({
      base: { 'src/compute.ts': compute, 'src/constants.ts': constants('2') },
      head: { 'src/compute.ts': compute, 'src/constants.ts': constants('compute()') },
    });

    expect(describeUses(graph)).toEqual([
      'src/constants.ts#<module> call compute: head 3:24-3:31',
      'src/constants.ts#B call compute: head 3:24-3:31',
    ]);
  });

  it('keeps each call site at its link’s earliest use, and ends a type’s use at its name', async () => {
    const unchanged = {
      'src/repo.ts': lines('export class Repo<T> {', '  item?: T;', '}', '', 'export class Box {}'),
      'src/ns.ts': lines('export class Base<T> {', '  value?: T;', '}'),
    };
    const main = (body: string, heritage: string): string =>
      lines(
        "import { Box, Repo } from './repo';",
        "import * as ns from './ns';",
        '',
        'export function make(): Repo<Box> {',
        body,
        '}',
        '',
        `export class K<T>${heritage} {}`,
      );
    const graph = await graphOf({
      base: { ...unchanged, 'src/main.ts': main('  return new Repo<Box>();', '') },
      head: { ...unchanged, 'src/main.ts': main('  return new Repo();', ' extends ns.Base<T>') },
    });

    expect(describeUses(graph)).toEqual([
      'src/main.ts#K type-usage Base: head 8:26-8:33',
      'src/main.ts#make type-usage Box: head 4:29-4:32',
      'src/main.ts#make call Repo: head 5:13-5:17',
      'src/main.ts#make type-usage Repo: head 4:24-4:28',
    ]);
    expect(
      graph.callSites.map(
        (site) =>
          `${site.from.qualifiedName} -> ${site.to.qualifiedName} ${site.side} ${String(site.line)}:${String(site.column)}`,
      ),
    ).toEqual(['K -> Base head 8:26', 'make -> Box head 4:29', 'make -> Repo head 4:24']);
  });
});

describe('sortedUniqueUses', () => {
  it('drops repeated uses and sorts by start, then end, line before column', () => {
    const use = (
      start: [number, number],
      end: [number, number],
    ): Pick<EdgeUse, 'start' | 'end'> => ({
      start: { line: start[0], column: start[1] },
      end: { line: end[0], column: end[1] },
    });

    expect(
      sortedUniqueUses([
        use([2, 0], [2, 4]),
        use([1, 5], [1, 9]),
        use([1, 5], [1, 7]),
        use([1, 5], [1, 9]),
      ]).map(describeUse),
    ).toEqual(['1:5-1:7', '1:5-1:9', '2:0-2:4']);
  });

  it('sorts by file first, a use without one before any, and keeps an exact use before a not-exact one at the same place', () => {
    const place = { start: { line: 1, column: 0 }, end: { line: 1, column: 4 } };
    const later = { start: { line: 2, column: 0 }, end: { line: 2, column: 4 } };
    const describePlaced = (use: Omit<EdgeUse, 'side'>): string =>
      `${use.filePath ?? 'from'} ${String(use.start.line)}${use.exact === false ? ' not exact' : ''}`;

    expect(
      sortedUniqueUses([
        { filePath: 'src/b.html', ...place },
        { filePath: 'src/a.html', ...later },
        { ...place, exact: false },
        { filePath: 'src/a.html', ...place },
        { ...place },
        { filePath: 'src/b.html', ...place },
      ]).map(describePlaced),
    ).toEqual(['from 1', 'from 1 not exact', 'src/a.html 1', 'src/a.html 2', 'src/b.html 1']);
  });
});

describe('edgeUsesOf and callSites', () => {
  it('read a link’s head uses even when nothing has walked its `from` on head yet', () => {
    const files = {
      'src/helper.ts': lines('export function helper(): void {}'),
      'src/run.ts': lines(
        "import { helper } from './helper';",
        '',
        'export function run(): void {',
        '  helper();',
        '}',
      ),
    };
    const { projects } = inMemoryChange({ base: files, head: files });
    const sides = {
      [Side.base]: new TargetSide(projects.base, headPaths([])),
      [Side.head]: new TargetSide(projects.head, (path) => path),
    };
    const run = { repoId: 'repo', filePath: 'src/run.ts', qualifiedName: 'run' };
    const helper = { repoId: 'repo', filePath: 'src/helper.ts', qualifiedName: 'helper' };
    const edge: Edge = { resolved: true, from: run, to: helper, kind: EdgeKind.call };

    const templates = new TemplateLinks(
      sides,
      { base: [], head: [] },
      { readBindings: readTemplateBindings, inlineTemplate: readInlineTemplate },
    );

    expect(edgeUsesOf([edge], sides, templates).map(({ uses }) => uses.map(describeUse))).toEqual([
      ['head 4:2-4:8'],
    ]);
    expect(callSites([edge], sides)).toEqual([
      { from: run, to: helper, side: Side.head, line: 4, column: 2 },
    ]);
  });
});
