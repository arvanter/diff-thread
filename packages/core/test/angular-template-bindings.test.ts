import { parseTemplate, TmplAstBoundEvent, TmplAstElement } from '@angular/compiler';
import { describe, expect, it } from 'vitest';
import { readTemplateBindings } from '../src/pipeline/angular-template-bindings.js';
import type { Span } from '../src/pipeline/symbol-index.js';
import {
  WHOLE_TEMPLATE,
  type TemplateBindings,
  type TemplatePlace,
} from '../src/pipeline/template-edges.js';

const PATH = 'src/app/card.html';

function facts(template: string): string[] {
  return readTemplateBindings(template, PATH).facts.map((fact) => `${fact.access} ${fact.member}`);
}

function markedText(text: string, places: readonly TemplatePlace[]): string {
  const spans = places.filter((place): place is Span => place !== WHOLE_TEMPLATE);
  let result = text;

  for (const { start, end } of [...spans].reverse()) {
    result = `${result.slice(0, start)}⟦${result.slice(start, end)}⟧${result.slice(end)}`;
  }

  return result;
}

function markedLines(text: string, places: readonly TemplatePlace[]): string {
  const lines = markedText(text, places)
    .split(/\r\n|\r|\n/)
    .filter((line) => line.includes('⟦'));

  return [...(places.includes(WHOLE_TEMPLATE) ? ['the whole template'] : []), ...lines].join(' | ');
}

function placed(template: string): string[] {
  return readTemplateBindings(template, PATH).facts.map(
    (fact) => `${fact.access} ${fact.member}: ${markedLines(template, fact.places)}`,
  );
}

const lines = (...text: string[]): string => [...text, ''].join('\n');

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

    const summary = (text: string): unknown => {
      const { facts: found, ...rest } = readTemplateBindings(text, PATH);

      return {
        ...rest,
        facts: found.map((fact) => ({
          member: fact.member,
          access: fact.access,
          places: fact.places.map((place) =>
            place === WHOLE_TEMPLATE ? place : text.slice(place.start, place.end),
          ),
        })),
      };
    };

    expect(summary(crlf)).toEqual(summary(lf));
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

describe('readTemplateBindings places', () => {
  it('gives each fact every place its member’s name is written: calls, `this.` calls, reads, writes and two-way bindings', () => {
    const template = lines(
      '<b (click)="save()" (dblclick)="this.save()">{{ name }}</b>',
      '<i [title]="name" (click)="count = 1" (focus)="this.count = 2"></i>',
      '<input [(ngModel)]="draft">',
    );

    expect(placed(template)).toEqual([
      'write count: <i [title]="name" (click)="⟦count⟧ = 1" (focus)="this.⟦count⟧ = 2"></i>',
      'write draft: <input [(ngModel)]="⟦draft⟧">',
      'read name: <b (click)="save()" (dblclick)="this.save()">{{ ⟦name⟧ }}</b> | <i [title]="⟦name⟧" (click)="count = 1" (focus)="this.count = 2"></i>',
      'call save: <b (click)="⟦save⟧()" (dblclick)="this.⟦save⟧()">{{ name }}</b>',
    ]);
  });

  it('places members in microsyntax and blocks', () => {
    const template = lines(
      '<li *ngFor="let order of orders">{{ order.id }}</li>',
      '@for (o of items; track o.id) { <i></i> }',
      '@switch (mode) { @case (1) { <b></b> } }',
      '@let total = price * 2;',
      '@defer (when ready) { <p></p> }',
      '<span i18n>{count, plural, =1 {one} other {many}}</span>',
    );

    expect(placed(template)).toEqual([
      'read count: <span i18n>{⟦count⟧, plural, =1 {one} other {many}}</span>',
      'read items: @for (o of ⟦items⟧; track o.id) { <i></i> }',
      'read mode: @switch (⟦mode⟧) { @case (1) { <b></b> } }',
      'read orders: <li *ngFor="let order of ⟦orders⟧">{{ order.id }}</li>',
      'read price: @let total = ⟦price⟧ * 2;',
      'read ready: @defer (when ⟦ready⟧) { <p></p> }',
    ]);
  });

  it('places `{{ }}` after whitespace', () => {
    const template = lines(
      '<p>',
      '  {{ name }}',
      '</p>',
      '<p>a   {{ b }}</p>',
      '<p>{{  c }}</p>',
      '<div>',
      '    {{ d }}   and   {{ e }}',
      '</div>',
    );

    expect(placed(template)).toEqual([
      'read b: <p>a   {{ ⟦b⟧ }}</p>',
      'read c: <p>{{  ⟦c⟧ }}</p>',
      'read d:     {{ ⟦d⟧ }}   and   {{ e }}',
      'read e:     {{ d }}   and   {{ ⟦e⟧ }}',
      'read name:   {{ ⟦name⟧ }}',
    ]);
  });

  it('gives places in the text as given, for LF, CRLF and a lone `\\r`', () => {
    const lf = lines(
      '<p>',
      '  {{ name }}',
      '</p>',
      '<button (click)="save(',
      '  draft)">x</button>',
      '<i [title]="name"></i>',
    );
    const marked = (text: string): string[] =>
      readTemplateBindings(text, PATH).facts.map(
        (fact) => `${fact.access} ${fact.member}: ${markedText(text, fact.places)}`,
      );
    const expected = marked(lf);

    expect(expected).toEqual([
      'read draft: <p>\n  {{ name }}\n</p>\n<button (click)="save(\n  ⟦draft⟧)">x</button>\n<i [title]="name"></i>\n',
      'read name: <p>\n  {{ ⟦name⟧ }}\n</p>\n<button (click)="save(\n  draft)">x</button>\n<i [title]="⟦name⟧"></i>\n',
      'call save: <p>\n  {{ name }}\n</p>\n<button (click)="⟦save⟧(\n  draft)">x</button>\n<i [title]="name"></i>\n',
    ]);
    expect(marked(lf.replace(/\n/g, '\r\n'))).toEqual(
      expected.map((line) => line.replace(/\n/g, '\r\n')),
    );
    expect(marked(lf.replace(/\n/g, '\r'))).toEqual(
      expected.map((line) => line.replace(/\n/g, '\r')),
    );
  });

  it('marks a place at or after an HTML entity in its binding as the whole template, and keeps entities in text and in `{{ }}` attributes exact', () => {
    const template = lines(
      '<b (click)="a &amp;&amp; save()" [title]="\'&lt;\' + name"></b>',
      '<i (click)="f(\'&lt;\', x, x)"></i>',
      '<p title="&amp; {{ t }}">&amp; {{ other }} &lt; {{ more }}</p>',
    );
    const result = readTemplateBindings(template, PATH);

    expect(placed(template)).toEqual([
      'read a: <b (click)="⟦a⟧ &amp;&amp; save()" [title]="\'&lt;\' + name"></b>',
      'call f: <i (click)="⟦f⟧(\'&lt;\', x, x)"></i>',
      'read more: <p title="&amp; {{ t }}">&amp; {{ other }} &lt; {{ ⟦more⟧ }}</p>',
      'read name: the whole template',
      'read other: <p title="&amp; {{ t }}">&amp; {{ ⟦other⟧ }} &lt; {{ more }}</p>',
      'call save: the whole template',
      'read t: <p title="&amp; {{ ⟦t⟧ }}">&amp; {{ other }} &lt; {{ more }}</p>',
      'read x: the whole template',
    ]);
    expect(result.facts.find((fact) => fact.member === 'x')?.places).toEqual([WHOLE_TEMPLATE]);
  });

  it('marks a place after an entity inside `{{ }}` or a `*` directive as the whole template, and keeps block and ICU places exact', () => {
    const template = lines(
      "<p>{{ g('&lt;', y, y) }} {{ z }}</p>",
      '<li *ngIf="ok &amp;&amp; open">x</li>',
      "@for (item of items; track pick('&lt;', item, rank)) { <i></i> }",
      "<span i18n>{count, plural, =1 {&amp; {{ h('&lt;', w, w) }}} other {x}}</span>",
    );

    expect(placed(template)).toEqual([
      "read count: <span i18n>{⟦count⟧, plural, =1 {&amp; {{ h('&lt;', w, w) }}} other {x}}</span>",
      "call g: <p>{{ ⟦g⟧('&lt;', y, y) }} {{ z }}</p>",
      "call h: <span i18n>{count, plural, =1 {&amp; {{ ⟦h⟧('&lt;', w, w) }}} other {x}}</span>",
      "read items: @for (item of ⟦items⟧; track pick('&lt;', item, rank)) { <i></i> }",
      'read ok: <li *ngIf="⟦ok⟧ &amp;&amp; open">x</li>',
      'read open: the whole template',
      "call pick: @for (item of items; track ⟦pick⟧('&lt;', item, rank)) { <i></i> }",
      "read rank: @for (item of items; track pick('&lt;', item, ⟦rank⟧)) { <i></i> }",
      "read w: <span i18n>{count, plural, =1 {&amp; {{ h('&lt;', ⟦w⟧, ⟦w⟧) }}} other {x}}</span>",
      'read y: the whole template',
      'read z: the whole template',
    ]);
  });

  it('keeps places exact after an `&` that starts no entity, such as `&&`', () => {
    const template = lines(
      '<b (click)="valid && save()" [title]="a && b"></b>',
      '<li *ngIf="user && user.admin">x</li>',
      '<p>{{ c && d }} {{ e }}</p>',
      '<i (click)="f(\'R & D\', go)"></i>',
    );

    expect(placed(template)).toEqual([
      'read a: <b (click)="valid && save()" [title]="⟦a⟧ && b"></b>',
      'read b: <b (click)="valid && save()" [title]="a && ⟦b⟧"></b>',
      'read c: <p>{{ ⟦c⟧ && d }} {{ e }}</p>',
      'read d: <p>{{ c && ⟦d⟧ }} {{ e }}</p>',
      'read e: <p>{{ c && d }} {{ ⟦e⟧ }}</p>',
      'call f: <i (click)="⟦f⟧(\'R & D\', go)"></i>',
      'read go: <i (click)="f(\'R & D\', ⟦go⟧)"></i>',
      'call save: <b (click)="valid && ⟦save⟧()" [title]="a && b"></b>',
      'read user: <li *ngIf="⟦user⟧ && ⟦user⟧.admin">x</li>',
      'read valid: <b (click)="⟦valid⟧ && save()" [title]="a && b"></b>',
    ]);
  });

  it('counts a character outside the BMP before a binding as two UTF-16 code units', () => {
    const template = '😀<b (click)="save()"></b>';

    expect(readTemplateBindings(template, PATH).facts).toEqual([
      { member: 'save', access: 'call', places: [{ start: 14, end: 18 }] },
    ]);
  });

  it('sorts each fact’s places, the whole template first, whatever order Angular visits them in', () => {
    const template = lines(
      '<b (click)="save()" [title]="save()"></b>',
      '<i (click)="go() &amp;&amp; go()"></i>',
    );
    const places = readTemplateBindings(template, PATH).facts.map((fact) => fact.places);

    expect(placed(template)).toEqual([
      'call go: the whole template | <i (click)="⟦go⟧() &amp;&amp; go()"></i>',
      'call save: <b (click)="⟦save⟧()" [title]="⟦save⟧()"></b>',
    ]);
    expect(places).toEqual([
      [WHOLE_TEMPLATE, { start: 54, end: 56 }],
      [
        { start: 12, end: 16 },
        { start: 29, end: 33 },
      ],
    ]);
  });
});
