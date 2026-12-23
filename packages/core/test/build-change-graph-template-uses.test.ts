import { describe, expect, it } from 'vitest';
import { readInlineTemplate } from '../src/pipeline/angular-resource-links.js';
import { readTemplateBindings } from '../src/pipeline/angular-template-bindings.js';
import { TargetSide } from '../src/pipeline/edge-targets.js';
import { edgeUsesOf } from '../src/pipeline/graph-positions.js';
import { headPaths } from '../src/pipeline/head-paths.js';
import { buildChangeGraph, mapHunksToSymbols, type ChangeGraph } from '../src/pipeline/index.js';
import { ResourceRole } from '../src/pipeline/resource-owners.js';
import { TemplateLinks } from '../src/pipeline/template-edges.js';
import {
  EdgeKind,
  Side,
  UnresolvedReason,
  type Edge,
  type EdgeUse,
  type EdgeUses,
} from '../src/types/index.js';
import { inMemoryChange, type Files, type InMemoryChange } from './helpers/in-memory-change.js';

const TIMEOUT = 120_000;

const NG = "import { Component } from '@angular/core';";

const lines = (...text: string[]): string => [...text, ''].join('\n');

const crlf = (files: Files): Record<string, string> =>
  Object.fromEntries(
    Object.entries(files).map(([path, text]) => [path, text.replace(/\n/g, '\r\n')]),
  );

function component(name: string, options: string, ...members: string[]): string {
  return lines(
    NG,
    '',
    `@Component({ selector: 'app-${name.toLowerCase()}', ${options} })`,
    `export class ${name} {`,
    ...members.map((member) => `  ${member}`),
    '}',
  );
}

function describeEdge(edge: Edge): string {
  const from = `${edge.from.filePath}#${edge.from.qualifiedName}`;

  return edge.resolved
    ? `${from} ${edge.kind} ${edge.to.qualifiedName}`
    : `${from} ${edge.kind} ? ${edge.toHint} (${edge.reason})`;
}

function describeUse(use: EdgeUse): string {
  const file = use.filePath === undefined ? '' : ` ${use.filePath}`;
  const exact = use.exact === false ? ' not exact' : '';

  return `${use.side}${file} ${String(use.start.line)}:${String(use.start.column)}-${String(use.end.line)}:${String(use.end.column)}${exact}`;
}

function describeEntry({ edge, uses }: EdgeUses): string {
  return `${describeEdge(edge)}: ${uses.map(describeUse).join(', ')}`;
}

function angularEntries(graph: ChangeGraph): EdgeUses[] {
  return graph.edgeUses.filter(
    ({ edge }) => edge.resolved || edge.reason !== UnresolvedReason.unresolvedImport,
  );
}

function usesFrom(graph: ChangeGraph, qualifiedName: string): string[] {
  return angularEntries(graph)
    .filter(({ edge }) => edge.from.qualifiedName === qualifiedName)
    .map(describeEntry);
}

function at(text: string, offset: number): string {
  const before = text.slice(0, offset);

  return `${String(before.split('\n').length)}:${String(offset - before.lastIndexOf('\n') - 1)}`;
}

function where(text: string, before: string, name: string): string {
  const found = text.indexOf(`${before}${name}`);

  if (found < 0) {
    throw new Error(`no ${before}${name} in the text`);
  }

  const start = found + before.length;

  return `${at(text, start)}-${at(text, start + name.length)}`;
}

function whole(text: string, part: string): string {
  const start = text.indexOf(part);

  return `${at(text, start)}-${at(text, start + part.length)}`;
}

async function graphOf(change: InMemoryChange): Promise<ChangeGraph> {
  const { projects, files } = inMemoryChange(change);
  const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });

  return buildChangeGraph({ projects, files, changes, linkedResources });
}

describe('buildChangeGraph: uses in Angular templates', { timeout: TIMEOUT }, () => {
  it('lists every use of a member a template file uses in several places, with its side, start and end in the template file', async () => {
    const card = component('Card', "templateUrl: './card.html'", "name = '';", 'save(): void {}');
    const html = lines(
      '<b (click)="save()">{{ name }}</b>',
      '<i (click)="save()" (focus)="this.save()" [title]="name"></i>',
    );
    const graph = await graphOf({
      base: { 'src/card.ts': card, 'src/card.html': lines('<b></b>') },
      head: { 'src/card.ts': card, 'src/card.html': html },
    });

    expect(usesFrom(graph, 'Card.<template>')).toEqual([
      `src/card.ts#Card.<template> reference Card.name: head src/card.html ${where(html, '{{ ', 'name')}, head src/card.html ${where(html, '[title]="', 'name')}`,
      `src/card.ts#Card.<template> call Card.save: head src/card.html ${where(html, '<b (click)="', 'save')}, head src/card.html ${where(html, '<i (click)="', 'save')}, head src/card.html ${where(html, 'this.', 'save')}`,
    ]);
  });

  it('lists a template gap’s uses the same way, and no entry for a gap in an unchanged template', async () => {
    const card = component('Card', "templateUrl: './card.html'");
    const html = lines('<b>{{ missing }}</b><i [title]="missing"></i>');
    const other = (value: number): string =>
      component(
        'Other',
        "templateUrl: './other.html'",
        'save(): number {',
        `  return ${String(value)};`,
        '}',
      );
    const otherHtml = lines('<b (click)="gone()"></b><i (click)="save()"></i>');
    const graph = await graphOf({
      base: {
        'src/card.ts': card,
        'src/card.html': lines('<b></b>'),
        'src/other.ts': other(1),
        'src/other.html': otherHtml,
      },
      head: {
        'src/card.ts': card,
        'src/card.html': html,
        'src/other.ts': other(2),
        'src/other.html': otherHtml,
      },
    });

    expect(
      angularEntries(graph)
        .filter(({ edge }) => !edge.resolved)
        .map(describeEntry),
    ).toEqual([
      `src/card.ts#Card.<template> reference ? Card: missing (template-member): head src/card.html ${where(html, '{{ ', 'missing')}, head src/card.html ${where(html, '[title]="', 'missing')}`,
    ]);
    expect(usesFrom(graph, 'Other.<template>')).toEqual([
      `src/other.ts#Other.<template> call Other.save: head src/other.html ${where(otherHtml, '<i (click)="', 'save')}`,
    ]);
  });

  it('places an inline template’s uses in the class file when its text maps exactly', async () => {
    const a = (template: string): string =>
      lines(
        NG,
        '',
        '@Component({',
        "  selector: 'app-a',",
        `  template: ${template},`,
        '})',
        'export class A {',
        "  name = '';",
        '',
        '  save(): void {}',
        '}',
      );
    const b = (template: string): string =>
      component('B', `template: ${template}`, "label = '';", 'go(): void {}');
    const aHead = a(['`', '    <b (click)="save()">', '      {{ name }}', '    </b>`'].join('\n'));
    const bHead = b(`'<i (click)="go()">{{ label }}</i>'`);
    const graph = await graphOf({
      base: { 'src/a.ts': a('`<b></b>`'), 'src/b.ts': b("'<i></i>'") },
      head: { 'src/a.ts': aHead, 'src/b.ts': bHead },
    });

    expect([...usesFrom(graph, 'A'), ...usesFrom(graph, 'B')]).toEqual([
      `src/a.ts#A reference A.name: head ${where(aHead, '{{ ', 'name')}`,
      `src/a.ts#A call A.save: head ${where(aHead, '(click)="', 'save')}`,
      `src/b.ts#B call B.go: head ${where(bHead, '(click)="', 'go')}`,
      `src/b.ts#B reference B.label: head ${where(bHead, '{{ ', 'label')}`,
    ]);
  });

  it('points an inline template’s uses after an escape sequence to the whole template, not exact, and keeps one before it exact', async () => {
    const literal =
      '\'<b>{{ first }}</b><i title="it\\\'s" (click)="save()"></i><u (click)="save()"></u>\'';
    const c = (template: string): string =>
      component('C', `template: ${template}`, "first = '';", 'save(): void {}');
    const card = component('Card', "templateUrl: './card.html'", 'a = true;', 'save(): void {}');
    const html = lines('<b (click)="a &amp;&amp; save()"></b>');
    const graph = await graphOf({
      base: {
        'src/c.ts': c("'<b></b>'"),
        'src/card.ts': card,
        'src/card.html': lines('<b></b>'),
      },
      head: { 'src/c.ts': c(literal), 'src/card.ts': card, 'src/card.html': html },
    });
    const head = c(literal);

    expect(usesFrom(graph, 'C')).toEqual([
      `src/c.ts#C reference C.first: head ${where(head, '{{ ', 'first')}`,
      `src/c.ts#C call C.save: head ${whole(head, literal)} not exact`,
    ]);
    expect(usesFrom(graph, 'Card.<template>')).toEqual([
      `src/card.ts#Card.<template> reference Card.a: head src/card.html ${where(html, '(click)="', 'a')}`,
      'src/card.ts#Card.<template> call Card.save: head src/card.html 1:0-2:0 not exact',
    ]);
  });

  it('uses a class’s decorator strings for its links to its own template and styles', async () => {
    const head = component(
      'C',
      "templateUrl: './c.html', styleUrl: './a.css', styleUrls: ['./b.css']",
    );
    const oldD = component('D', "templateUrl: './d.html'");
    const resources = { 'src/c.html': lines('<b></b>'), 'src/a.css': '', 'src/b.css': '' };
    const graph = await graphOf({
      base: {
        ...resources,
        'src/c.ts': component('C', "templateUrl: './c.html'"),
        'src/old-d.ts': oldD,
        'src/d.html': lines('<b></b>'),
      },
      head: { ...resources, 'src/c.ts': head, 'src/d.ts': component('D', "template: ''") },
      renames: { 'src/old-d.ts': 'src/d.ts' },
    });

    expect(usesFrom(graph, 'C')).toEqual([
      `src/c.ts#C reference C.<styles>: head ${where(head, 'styleUrl: ', "'./a.css'")}, head ${where(head, 'styleUrls: [', "'./b.css'")}`,
      `src/c.ts#C reference C.<template>: head ${where(head, 'templateUrl: ', "'./c.html'")}`,
    ]);
    expect(usesFrom(graph, 'D')).toEqual([
      `src/d.ts#D reference D.<template>: base ${where(oldD, 'templateUrl: ', "'./d.html'")}`,
    ]);
  });

  it('lists a shared template’s and a shared styles file’s links back to each class with no use', async () => {
    const files = (version: string): Record<string, string> => ({
      'src/a.ts': component('A', "templateUrl: './shared.html', styleUrls: ['./table.css']"),
      'src/b.ts': component('B', "templateUrl: './shared.html', styleUrls: ['./table.css']"),
      'src/shared.html': lines(`<p>${version}</p>`),
      'src/table.css': lines(`p { order: ${version}; }`),
    });
    const graph = await graphOf({ base: files('1'), head: files('2') });

    expect(
      graph.edgeUses
        .filter(({ edge }) => ['src/shared.html', 'src/table.css'].includes(edge.from.filePath))
        .map(({ edge, uses }) => `${describeEdge(edge)} ${JSON.stringify(uses)}`),
    ).toEqual([
      'src/shared.html#<template> reference A []',
      'src/shared.html#<template> reference B []',
      'src/table.css#<styles> reference A []',
      'src/table.css#<styles> reference B []',
    ]);
  });

  it('follows the `\\n`-only rule for LF, CRLF and a lone `\\r`, in template files and inline templates', async () => {
    const card = component('Card', "templateUrl: './card.html'", "name = '';", 'save(): void {}');
    const inline = (template: string): string =>
      component('I', `template: \`${template}\``, "label = '';", 'go(): void {}');
    const change = (html: string, template: string): InMemoryChange => ({
      base: {
        'src/card.ts': card,
        'src/card.html': lines('<b></b>'),
        'src/i.ts': inline('<i></i>'),
      },
      head: { 'src/card.ts': card, 'src/card.html': html, 'src/i.ts': inline(template) },
    });
    const lfHtml = lines('<b (click)="save()">', '  {{ name }}', '</b>');
    const lfTemplate = '<i (click)="go()">\n  {{ label }}\n</i>';
    const lfChange = change(lfHtml, lfTemplate);
    const lf = await graphOf(lfChange);
    const converted = await graphOf({ base: crlf(lfChange.base), head: crlf(lfChange.head) });
    const crTemplate = '<i (click)="go()">\r{{ label }}</i>';
    const cr = await graphOf(change('<b (click)="save()">\r{{ name }}</b>\n', crTemplate));
    const lfI = inline(lfTemplate);
    const crI = inline(crTemplate);

    expect([...usesFrom(lf, 'Card.<template>'), ...usesFrom(lf, 'I')]).toEqual([
      `src/card.ts#Card.<template> reference Card.name: head src/card.html ${where(lfHtml, '{{ ', 'name')}`,
      `src/card.ts#Card.<template> call Card.save: head src/card.html ${where(lfHtml, '(click)="', 'save')}`,
      `src/i.ts#I call I.go: head ${where(lfI, '(click)="', 'go')}`,
      `src/i.ts#I reference I.label: head ${where(lfI, '{{ ', 'label')}`,
    ]);
    expect(converted.edgeUses).toEqual(lf.edgeUses);
    expect([...usesFrom(cr, 'Card.<template>'), ...usesFrom(cr, 'I')]).toEqual([
      'src/card.ts#Card.<template> reference Card.name: head src/card.html 1:24-1:28',
      'src/card.ts#Card.<template> call Card.save: head src/card.html 1:12-1:16',
      `src/i.ts#I call I.go: head ${where(crI, '(click)="', 'go')}`,
      `src/i.ts#I reference I.label: head ${where(crI, '\r{{ ', 'label')}`,
    ]);
    expect(where(crI, '\r{{ ', 'label').split(':')[0]).toBe(
      where(crI, '(click)="', 'go').split(':')[0],
    );
  });

  it('counts a template file’s columns without its byte-order mark', async () => {
    const html = (label: string): string => `<b (click)="save()">${label}</b>\n`;
    const card = component('Card', "templateUrl: './card.html'", 'save(): void {}');
    const graph = await graphOf({
      base: { 'src/card.ts': card, 'src/card.html': `\uFEFF${html('1')}` },
      head: { 'src/card.ts': card, 'src/card.html': `\uFEFF${html('2')}` },
    });

    expect(usesFrom(graph, 'Card.<template>')).toContain(
      `src/card.ts#Card.<template> call Card.save: head src/card.html ${where(html('2'), '"', 'save')}`,
    );
  });

  it('sorts template uses by start, then end, whatever order Angular visits them in', async () => {
    const card = component('Card', "templateUrl: './card.html'", 'count = 0;');
    const html = lines('<p (click)="count = 1" [title]="count"></p>');
    const graph = await graphOf({
      base: { 'src/card.ts': card, 'src/card.html': lines('<p></p>') },
      head: { 'src/card.ts': card, 'src/card.html': html },
    });

    expect(usesFrom(graph, 'Card.<template>')).toEqual([
      `src/card.ts#Card.<template> reference Card.count: head src/card.html ${where(html, '(click)="', 'count')}, head src/card.html ${where(html, '[title]="', 'count')}`,
    ]);
  });

  it('keeps story order off template positions: no call site for a template edge, and the class’s call site at its TypeScript use when its inline template makes the same edge', async () => {
    const c = (call: string): string =>
      lines(
        NG,
        '',
        "@Component({ selector: 'app-c', template: '<b (click)=\"run()\"></b>' })",
        'export class C {',
        `  static {${call}}`,
        '',
        '  run(): void {}',
        '}',
      );
    const d = component('D', "templateUrl: './d.html'", 'go(): void {}');
    const cHead = c(' new C().run(); ');
    const graph = await graphOf({
      base: { 'src/c.ts': c(''), 'src/d.ts': d, 'src/d.html': lines('<b></b>') },
      head: { 'src/c.ts': cHead, 'src/d.ts': d, 'src/d.html': lines('<b (click)="go()"></b>') },
    });
    const [tsUse] = where(cHead, 'new C().', 'run').split('-');

    expect(usesFrom(graph, 'C')).toEqual([
      `src/c.ts#C call C.run: head ${where(cHead, '(click)="', 'run')}, head ${where(cHead, 'new C().', 'run')}`,
    ]);
    expect(usesFrom(graph, 'D.<template>')).toEqual([
      'src/d.ts#D.<template> call D.go: head src/d.html 1:12-1:14',
    ]);
    expect(
      graph.callSites.map(
        (site) =>
          `${site.from.qualifiedName} -> ${site.to.qualifiedName} ${site.side} ${String(site.line)}:${String(site.column)}`,
      ),
    ).toEqual([`C -> C.run head ${tsUse ?? ''}`]);
  });

  it('lists the uses in every template file of a class that links two, by file, then position, keeping both at one position', async () => {
    const card = lines(
      NG,
      '',
      "@Component({ selector: 'app-a', templateUrl: './a.html' })",
      "@Component({ selector: 'app-b', templateUrl: './b.html' })",
      'export class Card {',
      '  save(): void {}',
      '}',
    );
    const html = lines('<b (click)="save()"></b>');
    const graph = await graphOf({
      base: { 'src/card.ts': card, 'src/a.html': html, 'src/b.html': lines('<b></b>') },
      head: { 'src/card.ts': card, 'src/a.html': html, 'src/b.html': html },
    });

    expect(usesFrom(graph, 'Card.<template>')).toEqual([
      `src/card.ts#Card.<template> call Card.save: head src/a.html ${where(html, '(click)="', 'save')}, head src/b.html ${where(html, '(click)="', 'save')}`,
    ]);
  });

  it('lists a template’s base uses only when its head template doesn’t make the edge', async () => {
    const baseHtml = lines('<b (click)="old()"></b><i (click)="keep()"></i>');
    const headHtml = lines('<i (click)="keep()"></i>');
    const graph = await graphOf({
      base: {
        'src/card.ts': component(
          'Card',
          "templateUrl: './card.html'",
          'old(): void {}',
          'keep(): void {}',
        ),
        'src/card.html': baseHtml,
      },
      head: {
        'src/card.ts': component('Card', "templateUrl: './card.html'", 'keep(): void {}'),
        'src/card.html': headHtml,
      },
    });

    expect(usesFrom(graph, 'Card.<template>')).toEqual([
      `src/card.ts#Card.<template> call Card.keep: head src/card.html ${where(headHtml, '(click)="', 'keep')}`,
      `src/card.ts#Card.<template> call Card.old: base src/card.html ${where(baseHtml, '(click)="', 'old')}`,
    ]);
  });

  it('lists every base use of a link that has none on head, whatever else the diff changes', async () => {
    const parent = (member: string): string => lines(`export class P {${member}}`);
    const child = (...members: string[]): string =>
      lines(
        NG,
        "import { P } from './p';",
        '',
        `@Component({ selector: 'app-c', template: '<b (click)="m()"></b>' })`,
        'export class C extends P {',
        '  static {',
        '    new C().m();',
        '  }',
        ...members.map((member) => `  ${member}`),
        '}',
      );
    const baseChild = child('k(): void {}');
    const usesOfM = async (headChild: string): Promise<string[]> =>
      usesFrom(
        await graphOf({
          base: { 'src/p.ts': parent(' m(): void {} '), 'src/c.ts': baseChild },
          head: { 'src/p.ts': parent(''), 'src/c.ts': headChild },
        }),
        'C',
      ).filter((entry) => entry.includes(' P.m: '));
    const expected = [
      `src/c.ts#C call P.m: base ${where(baseChild, '(click)="', 'm')}, base ${where(baseChild, 'new C().', 'm')}`,
    ];

    expect(await usesOfM(baseChild)).toEqual(expected);
    expect(await usesOfM(child())).toEqual(expected);
  });

  it('places a base use in a renamed and edited template file', async () => {
    const baseHtml = lines('<b (click)="gone()"></b>');
    const headHtml = lines('<b (click)="keep()"></b>');
    const graph = await graphOf({
      base: {
        'src/card.ts': component(
          'C',
          "templateUrl: './card.html'",
          'gone(): void {}',
          'keep(): void {}',
        ),
        'src/card.html': baseHtml,
      },
      head: {
        'src/card.ts': component('C', "templateUrl: './card-view.html'", 'keep(): void {}'),
        'src/card-view.html': headHtml,
      },
      renames: { 'src/card.html': 'src/card-view.html' },
    });

    expect(usesFrom(graph, 'C.<template>')).toEqual([
      `src/card.ts#C.<template> call C.gone: base src/card.html ${where(baseHtml, '(click)="', 'gone')}`,
      `src/card.ts#C.<template> call C.keep: head src/card-view.html ${where(headHtml, '(click)="', 'keep')}`,
    ]);
  });
});

describe('edgeUsesOf', () => {
  it('throws when an edge that isn’t a shared back-link has no use on either side', () => {
    const files = {
      'src/helper.ts': lines('export function helper(): void {}'),
      'src/run.ts': lines('export function run(): void {}'),
    };
    const { projects } = inMemoryChange({ base: files, head: files });
    const sides = {
      [Side.base]: new TargetSide(projects.base, headPaths([])),
      [Side.head]: new TargetSide(projects.head, (path) => path),
    };
    const templates = new TemplateLinks(
      sides,
      { base: [], head: [] },
      { readBindings: readTemplateBindings, inlineTemplate: readInlineTemplate },
    );
    const run = { repoId: 'repo', filePath: 'src/run.ts', qualifiedName: 'run' };
    const helper = { repoId: 'repo', filePath: 'src/helper.ts', qualifiedName: 'helper' };
    const edge: Edge = { resolved: true, from: run, to: helper, kind: EdgeKind.call };

    expect(() => edgeUsesOf([edge], sides, templates)).toThrow(
      /src\/run\.ts#run call src\/helper\.ts#helper .*\(pipeline bug\)/,
    );
  });

  it('throws when a class’s link to its own template has no use, though a walk made it', () => {
    const files = {
      'src/card.ts': component('Card', "templateUrl: './card.html'"),
      'src/card.html': lines('<b></b>'),
    };
    const { projects } = inMemoryChange({ base: files, head: files });
    const sides = {
      [Side.base]: new TargetSide(projects.base, headPaths([])),
      [Side.head]: new TargetSide(projects.head, (path) => path),
    };
    const card = { filePath: 'src/card.ts', qualifiedName: 'Card' };
    const template = { filePath: 'src/card.ts', qualifiedName: 'Card.<template>' };
    const linked = {
      path: 'src/card.html',
      kind: ResourceRole.template,
      shared: false,
      symbol: template,
      users: [card],
      entries: [{ user: card, entries: [] }],
    };
    const templates = new TemplateLinks(
      sides,
      { base: [linked], head: [linked] },
      { readBindings: readTemplateBindings, inlineTemplate: readInlineTemplate },
    );
    const edge: Edge = {
      resolved: true,
      from: { repoId: 'repo', ...card },
      to: { repoId: 'repo', ...template },
      kind: EdgeKind.reference,
    };

    expect(() => edgeUsesOf([edge], sides, templates)).toThrow(
      /src\/card\.ts#Card reference src\/card\.ts#Card\.<template> .*\(pipeline bug\)/,
    );
  });
});
