import { afterAll, describe, expect, it } from 'vitest';
import { buildChangeGraph, mapHunksToSymbols, type ChangeGraph } from '../src/pipeline/index.js';
import type { ContextSymbol, Edge, FrontierEntry } from '../src/types/index.js';
import { crlfCopies } from './helpers/crlf-copy.js';
import { inMemoryChange, type InMemoryChange } from './helpers/in-memory-change.js';
import { graphFixture } from './helpers/map-fixture.js';

const FIXTURE_TIMEOUT = 120_000;

const ANGULAR_INSTALL = { repo: { installed: 'installed' } };

const ORDERS = 'src/app/orders/orders.component.ts';
const SUMMARY = 'src/app/shared/summary.html';
const BADGE = 'src/app/badge/badge.component.ts';
const LEGACY = 'src/app/legacy/legacy.component.ts';

function describeEdge(edge: Edge): string {
  const from = `${edge.from.filePath}#${edge.from.qualifiedName}`;

  return edge.resolved
    ? `${from} ${edge.kind} ${edge.to.filePath}#${edge.to.qualifiedName}`
    : `${from} ${edge.kind} ? ${edge.toHint} (${edge.reason})`;
}

function describeSymbol(context: ContextSymbol): string {
  const distances = [
    context.outgoingDistance === undefined ? [] : [`out ${String(context.outgoingDistance)}`],
    context.incomingDistance === undefined ? [] : [`in ${String(context.incomingDistance)}`],
  ].flat();

  return `${context.symbol.filePath}#${context.symbol.qualifiedName} ${distances.join(' ')} line ${String(context.line)}`;
}

function describeFrontier(entry: FrontierEntry): string {
  return `${entry.symbol.filePath}#${entry.symbol.qualifiedName} ${entry.reasons.join(',')} line ${String(entry.line)}`;
}

async function graphOf(change: InMemoryChange): Promise<ChangeGraph> {
  const { projects, files } = inMemoryChange(change);
  const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });

  return buildChangeGraph({ projects, files, changes, linkedResources });
}

const NG = "import { Component } from '@angular/core';\n";

function edgesFrom(graph: ChangeGraph, from: string): string[] {
  return graph.edges
    .filter((edge) => `${edge.from.filePath}#${edge.from.qualifiedName}` === from)
    .map(describeEdge);
}

describe('buildChangeGraph: Angular template edges', { timeout: FIXTURE_TIMEOUT }, () => {
  it('links a changed template to the members its bindings call, read and write, inherited ones included', async () => {
    const { graph } = await graphFixture('angular-templates', ANGULAR_INSTALL);

    expect(edgesFrom(graph, `${ORDERS}#OrdersComponent.<template>`)).toEqual([
      `${ORDERS}#OrdersComponent.<template> call src/app/base-list.ts#BaseList.refresh`,
      `${ORDERS}#OrdersComponent.<template> reference ${ORDERS}#OrdersComponent.open`,
      `${ORDERS}#OrdersComponent.<template> reference ${ORDERS}#OrdersComponent.orders`,
      `${ORDERS}#OrdersComponent.<template> call ${ORDERS}#OrdersComponent.save`,
      `${ORDERS}#OrdersComponent.<template> call ${ORDERS}#OrdersComponent.select`,
    ]);
  });

  it('resolves a shared template against every class that uses it, naming the class a member is missing from', async () => {
    const { graph } = await graphFixture('angular-templates', ANGULAR_INSTALL);
    const memberEdges = edgesFrom(graph, `${SUMMARY}#<template>`).filter(
      (edge) => !edge.endsWith('#SummaryA') && !edge.endsWith('#SummaryB'),
    );

    expect(memberEdges).toEqual([
      `${SUMMARY}#<template> call src/app/shared/summary-a.component.ts#SummaryA.close`,
      `${SUMMARY}#<template> reference src/app/shared/summary-a.component.ts#SummaryA.title`,
      `${SUMMARY}#<template> reference src/app/shared/summary-b.component.ts#SummaryB.title`,
      `${SUMMARY}#<template> call ? src/app/shared/summary-b.component.ts#SummaryB: close(...) (template-member)`,
    ]);
    expect(graph.edges.filter((edge) => !edge.resolved).map(describeEdge)).toEqual([
      `${SUMMARY}#<template> call ? src/app/shared/summary-b.component.ts#SummaryB: close(...) (template-member)`,
    ]);
  });

  it('links a changed inline template from its class', async () => {
    const { graph } = await graphFixture('angular-templates', ANGULAR_INSTALL);

    expect(edgesFrom(graph, `${BADGE}#Badge`)).toEqual([
      `${BADGE}#Badge reference ${BADGE}#Badge.label`,
      `${BADGE}#Badge call ${BADGE}#Badge.toggle`,
    ]);
  });

  it('walks a removed template on base, against the class under its base path', async () => {
    const { graph } = await graphFixture('angular-templates', ANGULAR_INSTALL);

    expect(edgesFrom(graph, `${LEGACY}#Legacy.<template>`)).toEqual([
      `${LEGACY}#Legacy.<template> call ${LEGACY}#Legacy.reload`,
    ]);
  });
});

describe('buildChangeGraph: template members on one class', { timeout: FIXTURE_TIMEOUT }, () => {
  const changedTemplate = (script: string, before: string, after: string): Promise<ChangeGraph> =>
    graphOf({
      base: { 'src/card.ts': script, 'src/card.html': before },
      head: { 'src/card.ts': script, 'src/card.html': after },
    });

  it('resolves the bindings of an anonymous default-export component', async () => {
    const graph = await changedTemplate(
      `${NG}@Component({ templateUrl: './card.html' })\nexport default class {\n  save(): void {}\n}\n`,
      '<b></b>\n',
      '<b (click)="save()"></b>\n',
    );

    expect(graph.edges.map(describeEdge)).toContain(
      'src/card.ts#default.<template> call src/card.ts#default.save',
    );
    expect(graph.edges.filter((edge) => !edge.resolved)).toEqual([]);
  });

  it('reports a template call to a constructor parameter property as unresolved, as the same call in code is', async () => {
    const graph = await changedTemplate(
      `${NG}@Component({ templateUrl: './card.html' })\nexport class Card {\n  constructor(public onDone: () => void) {}\n}\n`,
      '<b></b>\n',
      '<b (click)="onDone()">{{ onDone }}</b>\n',
    );

    expect(graph.edges.filter((edge) => !edge.resolved).map(describeEdge)).toEqual([
      'src/card.ts#Card.<template> call ? Card: onDone(...) (callback-parameter)',
    ]);
  });

  it('reports a member missing from the only class using a template', async () => {
    const graph = await changedTemplate(
      `${NG}@Component({ templateUrl: './card.html' })\nexport class Card {}\n`,
      '<b></b>\n',
      '<b (click)="close()"></b>\n',
    );

    expect(graph.edges.filter((edge) => !edge.resolved).map(describeEdge)).toEqual([
      'src/card.ts#Card.<template> call ? Card: close(...) (template-member)',
    ]);
  });

  it('warns that an inline template that is not a string literal is not linked', async () => {
    const card = (selector: string): string =>
      `${NG}const markup = '<b></b>';\n@Component({ selector: '${selector}', template: markup })\nexport class Card {}\n`;
    const graph = await graphOf({
      base: { 'src/card.ts': card('a') },
      head: { 'src/card.ts': card('b') },
    });

    expect(graph.warnings).toHaveLength(1);
    expect(graph.warnings[0]).toMatch(/^src\/card\.ts: Card .*not a string literal.*not linked/);
  });
});

describe('buildChangeGraph: templates as callers and context', { timeout: FIXTURE_TIMEOUT }, () => {
  it('finds an unchanged template as a caller of a changed member, at its class line', async () => {
    const { graph } = await graphFixture('angular-templates', ANGULAR_INSTALL);
    const profile = 'src/app/profile/profile.component.ts';

    expect(edgesFrom(graph, `${profile}#Profile.<template>`)).toEqual([
      `${profile}#Profile.<template> call ${profile}#Profile.save`,
    ]);
    expect(graph.context.symbols.map(describeSymbol)).toContain(
      `${profile}#Profile.<template> in 1 line 3`,
    );
  });

  it('links a template caller on a script-only diff and reports no gap from the unchanged template', async () => {
    const card = (value: number): string =>
      `${NG}@Component({ templateUrl: './card.html' })\nexport class Card {\n  save(): number {\n    return ${String(value)};\n  }\n}\n`;
    const template = '<button (click)="save()">{{ missing }}</button>\n';
    const graph = await graphOf({
      base: { 'src/card.ts': card(1), 'src/card.html': template },
      head: { 'src/card.ts': card(2), 'src/card.html': template },
    });

    expect(graph.edges.map(describeEdge)).toEqual([
      'src/card.ts#Card.<template> call src/card.ts#Card.save',
    ]);
    expect(graph.context.edges.map(describeEdge)).toEqual([
      'src/card.ts#Card reference src/card.ts#Card.<template>',
    ]);
    expect(graph.context.symbols.map(describeSymbol)).toEqual([
      'src/card.ts#Card in 2 line 2',
      'src/card.ts#Card.<template> in 1 line 2',
    ]);
    expect(graph.context.frontier.map(describeFrontier)).toEqual([
      'src/card.ts#Card depth-limit line 2',
    ]);
  });

  it('finds a member caller in an inline template as the class itself', async () => {
    const badge = (value: number): string =>
      `${NG}@Component({ template: '<b (click)="toggle()"></b>' })\nexport class Badge {\n  toggle(): number {\n    return ${String(value)};\n  }\n}\n`;
    const graph = await graphOf({
      base: { 'src/badge.ts': badge(1) },
      head: { 'src/badge.ts': badge(2) },
    });

    expect(graph.edges.map(describeEdge)).toEqual([
      'src/badge.ts#Badge call src/badge.ts#Badge.toggle',
    ]);
  });
});

describe('buildChangeGraph: template warnings', { timeout: FIXTURE_TIMEOUT }, () => {
  it('warns once per changed template, and changed inline template, about pipes and elements it does not link', async () => {
    const { graph } = await graphFixture('angular-templates', ANGULAR_INSTALL);

    expect(graph.warnings).toEqual([
      `${BADGE} (inline template of ${BADGE}#Badge): not linked: pipes \`uppercase\` (head)`,
      `src/app/orders/orders.component.html (template of ${ORDERS}#OrdersComponent): not linked: pipes \`currency\`; elements \`app-row\` (head)`,
    ]);
  });

  it('warns about a changed template that does not parse, but not about an unchanged one', async () => {
    const card = (value: number): string =>
      `${NG}@Component({ templateUrl: './card.html' })\nexport class Card {\n  save(): number {\n    return ${String(value)};\n  }\n}\n`;
    const unchanged = await graphOf({
      base: { 'src/card.ts': card(1), 'src/card.html': '<b (click)="save(">{{ x | date }}</b>\n' },
      head: { 'src/card.ts': card(2), 'src/card.html': '<b (click)="save(">{{ x | date }}</b>\n' },
    });
    const changed = await graphOf({
      base: { 'src/card.ts': card(1), 'src/card.html': '<b></b>\n' },
      head: { 'src/card.ts': card(1), 'src/card.html': '<b (click)="save(">x</b>\n' },
    });

    expect(unchanged.warnings).toEqual([]);
    expect(changed.warnings).toHaveLength(1);
    expect(changed.warnings[0]).toMatch(
      /^src\/card\.html: the template could not be parsed, so its bindings are not linked: .* \(head\)$/,
    );
  });
});

describe('buildChangeGraph: resource-use links', { timeout: FIXTURE_TIMEOUT }, () => {
  it('links a shared template to each class that uses it, sorted', async () => {
    const { graph } = await graphFixture('angular-templates', ANGULAR_INSTALL);

    expect(
      edgesFrom(graph, `${SUMMARY}#<template>`).filter(
        (edge) => edge.endsWith('#SummaryA') || edge.endsWith('#SummaryB'),
      ),
    ).toEqual([
      `${SUMMARY}#<template> reference src/app/shared/summary-a.component.ts#SummaryA`,
      `${SUMMARY}#<template> reference src/app/shared/summary-b.component.ts#SummaryB`,
    ]);
  });

  it('links a class to its own template and styles, and finds the class as their caller', async () => {
    const files = (selector: string): Record<string, string> => ({
      'src/card.ts': `${NG}@Component({ selector: '${selector}', templateUrl: './card.html', styleUrl: './card.css' })\nexport class Card {}\n`,
      'src/card.html': '<p>card</p>\n',
      'src/card.css': 'p {}\n',
    });
    const graph = await graphOf({ base: files('a'), head: files('b') });

    expect(graph.edges.filter((edge) => edge.resolved).map(describeEdge)).toEqual([
      'src/card.ts#Card reference src/card.ts#Card.<styles>',
      'src/card.ts#Card reference src/card.ts#Card.<template>',
    ]);
    expect(graph.context.symbols.map(describeSymbol)).toEqual([
      'src/card.ts#Card.<styles> out 1 line 2',
      'src/card.ts#Card.<template> out 1 line 2',
    ]);
  });

  it('finds the owning class as the caller of a changed template', async () => {
    const { graph } = await graphFixture('angular-templates', ANGULAR_INSTALL);

    expect(graph.edges.map(describeEdge)).toContain(
      `${ORDERS}#OrdersComponent reference ${ORDERS}#OrdersComponent.<template>`,
    );
  });
});

describe(
  'buildChangeGraph: templates on every run and platform',
  { timeout: FIXTURE_TIMEOUT },
  () => {
    const copies = crlfCopies();

    afterAll(copies.cleanup);

    it('gives byte-identical output on two runs', async () => {
      const first = await graphFixture('angular-templates', ANGULAR_INSTALL);
      const second = await graphFixture('angular-templates', ANGULAR_INSTALL);

      expect(JSON.stringify(second.graph)).toBe(JSON.stringify(first.graph));
    });

    it('gives the same graph when templates and sources are committed with CRLF line endings', async () => {
      const lf = await graphFixture('angular-templates', ANGULAR_INSTALL);
      const crlf = await graphFixture(await copies.copy('angular-templates'), ANGULAR_INSTALL);

      expect(JSON.stringify(crlf.graph)).toBe(JSON.stringify(lf.graph));
    });

    it('rejects promptly when aborted while a template is read', async () => {
      const card = `${NG}@Component({ templateUrl: './card.html' })\nexport class Card {\n  save(): void {}\n}\n`;
      const { projects, files } = inMemoryChange({
        base: { 'src/card.ts': card, 'src/card.html': '<b></b>\n' },
        head: { 'src/card.ts': card, 'src/card.html': '<b (click)="save()"></b>\n' },
      });
      const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });
      const controller = new AbortController();
      const fileSystem = projects.head.project.getFileSystem();
      const read = fileSystem.readFileSync.bind(fileSystem);

      fileSystem.readFileSync = (path, encoding) => {
        controller.abort(new Error('stopped'));

        return read(path, encoding);
      };

      await expect(
        buildChangeGraph({ projects, files, changes, linkedResources, signal: controller.signal }),
      ).rejects.toThrow('stopped');
    });
  },
);
