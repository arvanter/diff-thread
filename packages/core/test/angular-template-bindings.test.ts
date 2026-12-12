import { parseTemplate, TmplAstBoundEvent, TmplAstElement } from '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { readTemplateBindings } from '../src/pipeline/angular-template-bindings.js';
import type { TemplateBindings } from '../src/pipeline/template-edges.js';

function facts(template: string): string[] {
  return readTemplateBindings(template, 'src/app/card.html').facts.map(
    (fact) => `${fact.access} ${fact.member}`,
  );
}

describe('bundled Angular compiler', () => {
  it('parses a one-line template', () => {
    const parsed = parseTemplate('<button (click)="save()">Save</button>', 'smoke.html');
    const [button] = parsed.nodes;

    expect(parsed.errors ?? []).toEqual([]);
    expect(button).toBeInstanceOf(TmplAstElement);
    expect((button as TmplAstElement).outputs[0]).toBeInstanceOf(TmplAstBoundEvent);
  });
});

describe('readTemplateBindings', () => {
  it('reads an interpolation as a read', () => {
    expect(facts('<p>{{ name }}</p>')).toEqual(['read name']);
  });

  it('reads an event handler call as a call, not also a read', () => {
    expect(facts('<button (click)="save()">Save</button>')).toEqual(['call save']);
  });

  it('reads an assignment as a write', () => {
    expect(facts('<button (click)="open = true">Open</button>')).toEqual(['write open']);
  });

  it('reads a two-way binding as one write', () => {
    expect(facts('<input [(ngModel)]="name">')).toEqual(['write name']);
  });

  it('reads property and attribute bindings', () => {
    expect(facts('<img [src]="avatarUrl" [attr.alt]="this.title" [class.on]="active">')).toEqual([
      'read active',
      'read avatarUrl',
      'read title',
    ]);
  });

  it('reads only the root member of a property chain and the members in arguments', () => {
    expect(facts('<p (click)="user.rename(draft.name)">{{ user?.name }}</p>')).toEqual([
      'read draft',
      'read user',
    ]);
  });

  it('reads a structural directive expression but not its template variables', () => {
    expect(
      facts(
        '<li *ngFor="let order of orders; let i = index" (click)="pick(order, i)">{{ order.total }}</li>',
      ),
    ).toEqual(['read orders', 'call pick']);
  });

  it('reads control-flow, @let and @defer expressions but not their aliases', () => {
    expect(
      facts(
        [
          '@if (user$ | async; as user) { {{ user.name }} }',
          '@for (item of items; track trackId($index)) { {{ item.id }} {{ $index }} } @empty { {{ emptyText }} }',
          '@switch (mode) { @case (modes.edit) { <p>edit</p> } }',
          '@let total = sum(items);',
          '{{ total }}',
          '@defer (when ready) { <p>later</p> }',
        ].join('\n'),
      ),
    ).toEqual([
      'read emptyText',
      'read items',
      'read mode',
      'read modes',
      'read ready',
      'call sum',
      'call trackId',
      'read user$',
    ]);
  });

  it('gives no member for $event, a template reference, $any or an arrow parameter', () => {
    expect(
      facts(
        '<input #box (keyup)="onKey($event, box.value)" (blur)="$any(form).touch()" (focus)="rows.forEach(row => mark(row))">',
      ),
    ).toEqual(['read form', 'call mark', 'call onKey', 'read rows']);
  });

  it('reads ICU expressions', () => {
    expect(facts('<span i18n>{count, plural, =1 {one {{ unit }}} other {many}}</span>')).toEqual([
      'read count',
      'read unit',
    ]);
  });

  it('reports pipes and custom element tags, sorted and de-duplicated', () => {
    const result = readTemplateBindings(
      '<app-row *ngFor="let row of rows"></app-row><ng-container></ng-container><app-header></app-header><app-row></app-row>{{ price | currency }} {{ when | date: "short" | lowercase }} {{ total | currency }}',
      'src/app/card.html',
    );

    expect(result.pipes).toEqual(['currency', 'date', 'lowercase']);
    expect(result.tags).toEqual(['app-header', 'app-row']);
  });

  it('de-duplicates facts and sorts them by member, then access', () => {
    expect(
      facts('{{ save }} <a (click)="save()">{{ save }}</a> <b (click)="save = null"></b>'),
    ).toEqual(['call save', 'read save', 'write save']);
  });

  it('gives the same result for a CRLF template', () => {
    const lf = '<p>\n  {{ name }}\n</p>\n<button (click)="save(\n  draft)">x</button>';
    const crlf = lf.replace(/\n/g, '\r\n');

    expect(readTemplateBindings(crlf, 'src/app/card.html')).toEqual(
      readTemplateBindings(lf, 'src/app/card.html'),
    );
  });

  it('gives a warning and nothing else for a template that does not parse', () => {
    const result: TemplateBindings = readTemplateBindings(
      '<p>{{ name }}</p><button (click)="save(">x</button>',
      'src/app/card.html',
    );

    expect(result.facts).toEqual([]);
    expect(result.pipes).toEqual([]);
    expect(result.tags).toEqual([]);
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toMatch(/^src\/app\/card\.html: the template could not be parsed/);
  });
});
