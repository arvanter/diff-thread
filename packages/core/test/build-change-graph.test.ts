import { describe, expect, it } from 'vitest';
import { buildChangeGraph, mapHunksToSymbols, type ChangeGraph } from '../src/pipeline/index.js';
import type { Edge } from '../src/types/index.js';
import { inMemoryChange, type InMemoryChange } from './helpers/in-memory-change.js';
import { graphFixture } from './helpers/map-fixture.js';

const FIXTURE_TIMEOUT = 60_000;

function describeEdge(edge: Edge): string {
  const from = `${edge.from.filePath}#${edge.from.qualifiedName}`;

  return edge.resolved
    ? `${from} ${edge.kind} ${edge.to.filePath}#${edge.to.qualifiedName}`
    : `${from} ${edge.kind} ? ${edge.toHint} (${edge.reason})`;
}

async function graphOf(change: InMemoryChange): Promise<ChangeGraph> {
  const { projects, files } = inMemoryChange(change);
  const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });

  return buildChangeGraph({ projects, files, changes, linkedResources });
}

async function edgesOf(change: InMemoryChange): Promise<string[]> {
  return (await graphOf(change)).edges.map(describeEdge);
}

async function fixtureEdges(name: string, options = {}): Promise<string[]> {
  return (await graphFixture(name, options)).graph.edges.map(describeEdge);
}

describe('buildChangeGraph: locating targets', () => {
  it('names a method, a property arrow, an object-literal member and a destructured binding as the mapper does', async () => {
    const targets = [
      'export class Service {',
      '  run(): number {',
      '    return 1;',
      '  }',
      '',
      '  handle = (): number => 2;',
      '}',
      '',
      'export const table = {',
      '  pick(): number {',
      '    return 3;',
      '  },',
      '};',
      '',
      'export const { scale } = { scale: (value: number): number => value * 2 };',
      '',
    ].join('\n');
    const caller = [
      "import { Service, scale, table } from './targets';",
      '',
      'export function caller(service: Service): number {',
      '  return service.run() + service.handle() + table.pick() + scale(1);',
      '}',
      '',
    ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/targets.ts': targets },
        head: { 'src/targets.ts': targets, 'src/caller.ts': caller },
      }),
    ).toEqual([
      'src/caller.ts#caller call src/targets.ts#<module>',
      'src/caller.ts#caller type-usage src/targets.ts#Service',
      'src/caller.ts#caller call src/targets.ts#Service.handle',
      'src/caller.ts#caller call src/targets.ts#Service.run',
      'src/caller.ts#caller call src/targets.ts#table',
      'src/caller.ts#caller reference src/targets.ts#table',
    ]);
  });

  it(
    'gives a renamed target its head path and a deleted target its base path when walking a removed symbol',
    async () => {
      expect(await fixtureEdges('moved-target')).toEqual([
        'src/caller.ts#legacy call src/gone.ts#gone',
        'src/caller.ts#legacy call src/helper.ts#helper',
      ]);
    },
    FIXTURE_TIMEOUT,
  );
});

describe('buildChangeGraph: merged declarations', () => {
  it.each(['../ext', '../zz-ext'])(
    'locates a type merged with one outside the repo (at %s) to its repo declaration',
    async (outsideFolder) => {
      const user = [
        'export function read(settings: Settings): string {',
        '  return settings.local;',
        '}',
        '',
      ].join('\n');
      const declarations = {
        [`${outsideFolder}/globals.d.ts`]: 'interface Settings {\n  shared: string;\n}\n',
        'src/globals.d.ts': 'interface Settings {\n  local: string;\n}\n',
      };

      expect(
        await edgesOf({
          base: declarations,
          head: { ...declarations, 'src/user.ts': user },
        }),
      ).toEqual(['src/user.ts#read type-usage src/globals.d.ts#Settings']);
    },
  );
});

describe('buildChangeGraph: any from a package', () => {
  it('gives no edge for a call through an any-typed package export', async () => {
    const anyPackage = {
      'node_modules/anylib/package.json': '{ "name": "anylib", "types": "index.d.ts" }',
      'node_modules/anylib/index.d.ts': 'declare const lib: any;\nexport = lib;\n',
    };
    const use = (body: string): string =>
      [
        "import lib = require('anylib');",
        '',
        'export function use(): void {',
        `  ${body}`,
        '}',
        '',
      ].join('\n');
    const outsideProject = Object.keys(anyPackage);

    expect(
      await edgesOf({
        base: { ...anyPackage, 'src/use.ts': use('return;') },
        head: { ...anyPackage, 'src/use.ts': use('lib.doThing();\n  lib.nested.deeper();') },
        outsideProject,
      }),
    ).toEqual([]);
  });
});

describe('buildChangeGraph: inline callees', () => {
  it('gives no edge for calling a function or class written in place, but walks inside it', async () => {
    const mix = [
      'export class Base {}',
      '',
      'export function mixin<T>(base: T, extra: unknown): T {',
      '  return extra === undefined ? base : base;',
      '}',
      '',
      'export function helper(): void {}',
      '',
    ].join('\n');
    const use = [
      "import { Base, helper, mixin } from './mix';",
      '',
      'export function start(): void {',
      '  (() => helper())();',
      '  (function () {',
      '    helper();',
      '  })();',
      '  new (class {})();',
      '}',
      '',
      'export class Mixed extends mixin(Base, class {}) {}',
      '',
    ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/mix.ts': mix },
        head: { 'src/mix.ts': mix, 'src/use.ts': use },
      }),
    ).toEqual([
      'src/use.ts#Mixed reference src/mix.ts#Base',
      'src/use.ts#Mixed call src/mix.ts#mixin',
      'src/use.ts#start call src/mix.ts#helper',
    ]);
  });
});

describe('buildChangeGraph: constructors', () => {
  it('links `new` to the constructor when the class declares one, else to the class', async () => {
    const classes = [
      'export class Gauge {',
      '  constructor(readonly level: number) {}',
      '}',
      '',
      'export class Plain {}',
      '',
    ].join('\n');
    const build = (body: string): string =>
      [
        "import { Gauge, Plain } from './classes';",
        '',
        'export function build(): void {',
        `  ${body}`,
        '}',
        '',
      ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/classes.ts': classes, 'src/build.ts': build('return;') },
        head: { 'src/classes.ts': classes, 'src/build.ts': build('new Gauge(1);\n  new Plain();') },
      }),
    ).toEqual([
      'src/build.ts#build call src/classes.ts#Gauge.constructor',
      'src/build.ts#build call src/classes.ts#Plain',
    ]);
  });

  it('links `super(...)` to the base constructor when the base declares one, else to the base class', async () => {
    const bases = [
      'export class Gauge {',
      '  constructor(readonly level: number) {}',
      '}',
      '',
      'export class Plain {}',
      '',
    ].join('\n');
    const derived = (body: string): string =>
      [
        "import { Gauge, Plain } from './bases';",
        '',
        'export class Fuel extends Gauge {',
        '  constructor() {',
        `    super(${body});`,
        '  }',
        '}',
        '',
        'export class Empty extends Plain {',
        '  constructor() {',
        '    super();',
        `    void ${body};`,
        '  }',
        '}',
        '',
      ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/bases.ts': bases, 'src/derived.ts': derived('0') },
        head: { 'src/bases.ts': bases, 'src/derived.ts': derived('1') },
      }),
    ).toEqual([
      'src/derived.ts#Empty.constructor call src/bases.ts#Plain',
      'src/derived.ts#Fuel.constructor call src/bases.ts#Gauge.constructor',
    ]);
  });
});

describe('buildChangeGraph: injected fields and callback properties', () => {
  it('makes inject(token) fields, namespaced @Inject and unset function properties unresolved, but not inject(Class)', async () => {
    const tokens = [
      'export class Store {',
      '  save(): void {}',
      '}',
      '',
      "export const AUDIT = { name: 'audit' };",
      '',
      'export function inject<T>(token: unknown): T {',
      '  return token as T;',
      '}',
      '',
      'export const ng = {',
      '  Inject: (token: unknown) => (target: unknown, key: unknown, index: number): unknown => [token, target, key, index],',
      '};',
      '',
    ].join('\n');
    const panel = (body: string): string =>
      [
        "import { AUDIT, inject, ng, Store } from './tokens';",
        '',
        'export class Panel {',
        '  private audit = inject<Store>(AUDIT);',
        '  private store = inject<Store>(Store);',
        '  onChange!: (value: number) => void;',
        '',
        '  constructor(@ng.Inject(AUDIT) private legacy: Store) {}',
        '',
        '  run(): void {',
        `    ${body}`,
        '  }',
        '}',
        '',
      ].join('\n');
    const calls =
      'this.audit.save();\n    this.store.save();\n    this.onChange(1);\n    this.legacy.save();';

    expect(
      await edgesOf({
        base: { 'src/tokens.ts': tokens, 'src/panel.ts': panel('return;') },
        head: { 'src/tokens.ts': tokens, 'src/panel.ts': panel(calls) },
      }),
    ).toEqual([
      'src/panel.ts#Panel.run call src/tokens.ts#Store.save',
      'src/panel.ts#Panel.run call ? this.audit.save(...) (injection-token)',
      'src/panel.ts#Panel.run call ? this.legacy.save(...) (injection-token)',
      'src/panel.ts#Panel.run call ? this.onChange(...) (callback-property)',
    ]);
  });
});

describe('buildChangeGraph: static blocks', () => {
  it('walks a changed static block as part of its class', async () => {
    const registry = 'export function register(target: unknown): void {\n  void target;\n}\n';
    const widget = (body: string): string =>
      [
        "import { register } from './registry';",
        '',
        'export class Widget {',
        '  static {',
        `    ${body}`,
        '  }',
        '}',
        '',
      ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/registry.ts': registry, 'src/widget.ts': widget('void 0;') },
        head: { 'src/registry.ts': registry, 'src/widget.ts': widget('register(this);') },
      }),
    ).toEqual(['src/widget.ts#Widget call src/registry.ts#register']);
  });
});

describe('buildChangeGraph: const assertions', () => {
  it('gives no type-usage edge for `as const` or `<const>`', async () => {
    const source = (value: string): string =>
      [
        `export const Mode = { on: '${value}' } as const;`,
        '',
        `export const Flags = <const>['${value}'];`,
        '',
      ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/mode.ts': source('a') },
        head: { 'src/mode.ts': source('b') },
      }),
    ).toEqual([]);
  });
});

describe('buildChangeGraph: line endings', () => {
  it('gives the same edges and hints for a CRLF checkout as for LF', async () => {
    const dispatch = (body: string): string =>
      [
        'export function dispatch(handlers: { [name: string]: () => void }, name: string): void {',
        `  ${body}`,
        '}',
        '',
      ].join('\n');
    const call = 'handlers[\n    name\n  ]();';
    const crlf = (text: string): string => text.replace(/\n/g, '\r\n');
    const lf = await edgesOf({
      base: { 'src/dispatch.ts': dispatch('return;') },
      head: { 'src/dispatch.ts': dispatch(call) },
    });

    expect(lf).toEqual([
      'src/dispatch.ts#dispatch call ? handlers[name](...) (dynamic-property-access)',
    ]);
    expect(
      await edgesOf({
        base: { 'src/dispatch.ts': crlf(dispatch('return;')) },
        head: { 'src/dispatch.ts': crlf(dispatch(call)) },
      }),
    ).toEqual(lf);
  });
});

describe('buildChangeGraph: union receivers', () => {
  it('links a call on a union to every member it may run, and an optional receiver to its one member', async () => {
    const shapes = [
      'export class Circle {',
      '  draw(): void {}',
      '}',
      '',
      'export class Square {',
      '  draw(): void {}',
      '}',
      '',
    ].join('\n');
    const render = (body: string): string =>
      [
        "import type { Circle, Square } from './shapes';",
        '',
        'export function render(shape: Circle | Square, maybe: Circle | undefined): void {',
        `  ${body}`,
        '}',
        '',
      ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/shapes.ts': shapes, 'src/render.ts': render('return;') },
        head: {
          'src/shapes.ts': shapes,
          'src/render.ts': render('shape.draw();\n  maybe?.draw();'),
        },
      }),
    ).toEqual([
      'src/render.ts#render type-usage src/shapes.ts#Circle',
      'src/render.ts#render call src/shapes.ts#Circle.draw',
      'src/render.ts#render type-usage src/shapes.ts#Square',
      'src/render.ts#render call src/shapes.ts#Square.draw',
    ]);
  });
});

describe('buildChangeGraph: shared lines', () => {
  it('walks a changed line shared by two declarations as `<module>`', async () => {
    const compute = 'export function compute(): number {\n  return 2;\n}\n';

    expect(
      await edgesOf({
        base: {
          'src/compute.ts': compute,
          'src/constants.ts':
            "import { compute } from './compute';\n\nexport const A = 1, B = 2;\n",
        },
        head: {
          'src/compute.ts': compute,
          'src/constants.ts':
            "import { compute } from './compute';\n\nexport const A = 1, B = compute();\n",
        },
      }),
    ).toEqual(['src/constants.ts#<module> call src/compute.ts#compute']);
  });
});

describe('buildChangeGraph: classifying targets', () => {
  it('makes a call through a parameter unresolved, and drops self-edges', async () => {
    const before = 'export function each(items: string[]): void {}\n';
    const after = [
      'export function each(items: string[], visit: (item: string) => void): void {',
      '  items.forEach((item) => visit(item));',
      '  each([], visit);',
      '}',
      '',
    ].join('\n');

    expect(
      await edgesOf({ base: { 'src/each.ts': before }, head: { 'src/each.ts': after } }),
    ).toEqual(['src/each.ts#each call ? visit(...) (callback-parameter)']);
  });

  it('makes a call through a local variable unresolved, unless the local is a function written there', async () => {
    const source = (body: string): string =>
      [
        'export function dispatch(',
        '  lookup: (name: string) => () => void,',
        '  listeners: (() => void)[],',
        '  options: { onDone: () => void },',
        '): void {',
        `  ${body}`,
        '}',
        '',
      ].join('\n');
    const calls = [
      "const handler = lookup('save');",
      '  handler();',
      '  for (const listener of listeners) listener();',
      '  const { onDone } = options;',
      '  onDone();',
      '  const helper = (): void => undefined;',
      '  helper();',
    ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/dispatch.ts': source('return;') },
        head: { 'src/dispatch.ts': source(calls) },
      }),
    ).toEqual([
      'src/dispatch.ts#dispatch call ? handler(...) (local-variable)',
      'src/dispatch.ts#dispatch call ? listener(...) (local-variable)',
      'src/dispatch.ts#dispatch call ? lookup(...) (callback-parameter)',
      'src/dispatch.ts#dispatch call ? onDone(...) (local-variable)',
    ]);
  });

  it('makes an abstract member call unresolved', async () => {
    const source = (body: string): string =>
      [
        'export abstract class Repo {',
        '  abstract save(): void;',
        '',
        '  persist(): void {',
        `    ${body}`,
        '  }',
        '}',
        '',
      ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/repo.ts': source('return;') },
        head: { 'src/repo.ts': source('this.save();') },
      }),
    ).toEqual(['src/repo.ts#Repo.persist call ? this.save(...) (abstract-member)']);
  });

  it('makes a call on a token-injected constructor parameter unresolved', async () => {
    const source = (body: string): string =>
      [
        'declare function Inject(token: unknown): ParameterDecorator;',
        '',
        "export const AUDIT = 'audit';",
        '',
        'export class Audit {',
        '  write(): void {}',
        '}',
        '',
        'export class Shop {',
        '  constructor(@Inject(AUDIT) private readonly audit: Audit) {}',
        '',
        '  buy(): void {',
        `    ${body}`,
        '  }',
        '}',
        '',
      ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/shop.ts': source('return;') },
        head: { 'src/shop.ts': source('this.audit.write();') },
      }),
    ).toEqual(['src/shop.ts#Shop.buy call ? this.audit.write(...) (injection-token)']);
  });

  it('makes a call on an any-typed value unresolved and still links the variable', async () => {
    const source = (body: string): string =>
      [
        'declare const loose: any;',
        '',
        'export function poke(): void {',
        `  ${body}`,
        '}',
        '',
      ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/poke.ts': source('return;') },
        head: { 'src/poke.ts': source('loose.go(1,\n    2);') },
      }),
    ).toEqual([
      'src/poke.ts#poke reference src/poke.ts#loose',
      'src/poke.ts#poke call ? loose.go(...) (any-typed)',
    ]);
  });

  it(
    'makes an interface member call unresolved, and nothing else',
    async () => {
      expect(await fixtureEdges('dependency-injection')).toEqual([
        'src/order-service.ts#OrderService.placeOrder call ? this.logger.log(...) (interface-member)',
      ]);
    },
    FIXTURE_TIMEOUT,
  );

  it(
    'gives type-usage edges for an interface and treats lib methods as external',
    async () => {
      expect(await fixtureEdges('changed-interface')).toEqual([
        'src/distance.ts#distance type-usage src/point.ts#Point',
        'src/draw.ts#draw type-usage src/point.ts#Point',
      ]);
    },
    FIXTURE_TIMEOUT,
  );

  it(
    'makes dynamic property access unresolved and resolves a literal key',
    async () => {
      expect(await fixtureEdges('dynamic-access')).toEqual([
        'src/dispatch.ts#dispatch type-usage src/dispatch.ts#HandlerName',
        'src/dispatch.ts#dispatch reference src/handlers.ts#handlers',
        'src/dispatch.ts#dispatch call ? handlers[name](...) (dynamic-property-access)',
        'src/dispatch.ts#saveNow call src/handlers.ts#handlers',
        'src/dispatch.ts#saveNow reference src/handlers.ts#handlers',
      ]);
    },
    FIXTURE_TIMEOUT,
  );

  it(
    'surfaces broken imports, and gives package and lib calls no edge',
    async () => {
      expect(await fixtureEdges('broken-import', { repo: { installed: 'installed' } })).toEqual([
        'src/report.ts#report type-usage ? MissingShape (unresolved-import)',
        'src/report.ts#report call ? describeMissing(...) (unresolved-import)',
        'src/report.ts#report call ? fromGone(...) (dependency-import-unresolved)',
        'src/report.ts#report call ? starred(...) (no-symbol)',
      ]);
    },
    FIXTURE_TIMEOUT,
  );
});

describe('buildChangeGraph: walking changed declarations', () => {
  it(
    'gives a leaf function no outgoing edges, only its caller’s edge into it',
    async () => {
      expect(await fixtureEdges('simple-call-chain')).toEqual(['src/b.ts#b call src/c.ts#c']);
    },
    FIXTURE_TIMEOUT,
  );

  it(
    'walks a class only through its decorators, heritage and type parameters',
    async () => {
      const edges = await fixtureEdges('symbol-shapes');

      expect(edges.filter((edge) => edge.startsWith('src/temperature.ts#'))).toEqual([]);
      expect(edges.filter((edge) => edge.startsWith('src/shapes.ts#'))).toEqual([
        'src/shapes.ts#Square type-usage src/shapes.ts#Base',
        'src/shapes.ts#describe type-usage src/shapes.ts#Shape',
        'src/shapes.ts#legacyArea type-usage src/shapes.ts#Shape',
      ]);
    },
    FIXTURE_TIMEOUT,
  );

  it(
    'walks a property and a method that use anonymous callbacks',
    async () => {
      expect(await fixtureEdges('anonymous-callback')).toEqual([
        'src/handler.ts#handler call src/wrap.ts#wrap',
        'src/user-service.ts#UserService.activeCount type-usage src/rx.ts#Observable',
        'src/user-service.ts#UserService.activeCount call src/rx.ts#map',
        'src/user-service.ts#UserService.activeCount call ? this.store.users$.pipe(...) (interface-member)',
        'src/user-service.ts#UserService.users$ call src/rx.ts#map',
        'src/user-service.ts#UserService.users$ call ? this.store.users$.pipe(...) (interface-member)',
      ]);
    },
    FIXTURE_TIMEOUT,
  );

  it(
    'walks the loose statements of a module',
    async () => {
      expect(await fixtureEdges('module-wiring')).toEqual([
        'src/routes.ts#<module> reference src/router.ts#router',
        'src/routes.ts#<module> call src/users.ts#countUsers',
        'src/routes.ts#<module> call src/users.ts#listUsers',
        'src/routes.ts#<module> call ? response.send(...) (interface-member)',
        'src/routes.ts#<module> call ? router.get(...) (interface-member)',
      ]);
    },
    FIXTURE_TIMEOUT,
  );

  it(
    'gives byte-identical output on two runs',
    async () => {
      const first = await graphFixture('module-wiring');
      const second = await graphFixture('module-wiring');

      expect(JSON.stringify(second.graph)).toBe(JSON.stringify(first.graph));
    },
    FIXTURE_TIMEOUT,
  );

  it('rejects promptly once the signal is aborted', async () => {
    const { projects, files } = inMemoryChange({
      base: { 'src/a.ts': 'export const a = 1;\n' },
      head: { 'src/a.ts': 'export const a = 2;\n' },
    });
    const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });
    const controller = new AbortController();
    const pending = buildChangeGraph({
      projects,
      files,
      changes,
      linkedResources,
      signal: controller.signal,
    });

    controller.abort(new Error('stop'));

    await expect(pending).rejects.toThrow('stop');
  });
});

function typeInfoOf(graph: ChangeGraph): string[] {
  return graph.typeInfo.map(
    (info) =>
      `${info.symbol.filePath}#${info.symbol.qualifiedName} ${info.change} in=${JSON.stringify(info.inputTypes)} out=${JSON.stringify(info.outputTypes)} changed=${String(info.hasChangedTypes)}`,
  );
}

describe('buildChangeGraph: type info', () => {
  it(
    'reads parameter and return annotations and flags changed types',
    async () => {
      expect(typeInfoOf((await graphFixture('changed-interface')).graph)).toEqual([
        'src/distance.ts#distance modified in=["Point","Point"] out=["number"] changed=true',
        'src/draw.ts#draw modified in=["Point[]"] out=["string"] changed=true',
        'src/point.ts#Point signature-changed in=[] out=[] changed=false',
      ]);
    },
    FIXTURE_TIMEOUT,
  );

  it('uses overload signatures, not the implementation', async () => {
    const source = (extra: string): string =>
      [
        'export function parse(input: string): number;',
        'export function parse(input: number): number;',
        'export function parse(input: boolean): number;',
        'export function parse(input: string | number | boolean): number {',
        `  return Number(input)${extra};`,
        '}',
        '',
      ].join('\n');

    expect(
      typeInfoOf(
        await graphOf({
          base: { 'src/parse.ts': source('') },
          head: { 'src/parse.ts': source(' + 0') },
        }),
      ),
    ).toEqual([
      'src/parse.ts#parse modified in=["string","number","boolean"] out=["number"] changed=false',
    ]);
  });

  it('prints an inline type literal on one line', async () => {
    const source = (value: string): string =>
      [
        'export function configure(options: {',
        '  name: string;',
        '  size: number;',
        '}): { ok: boolean } {',
        `  return { ok: options.name === '${value}' };`,
        '}',
        '',
      ].join('\n');

    expect(
      typeInfoOf(
        await graphOf({
          base: { 'src/configure.ts': source('a') },
          head: { 'src/configure.ts': source('b') },
        }),
      ),
    ).toEqual([
      'src/configure.ts#configure modified in=["{ name: string; size: number; }"] out=["{ ok: boolean; }"] changed=false',
    ]);
  });

  it('reads a get/set pair, constructor parameters and an unannotated arrow', async () => {
    const source = (value: string): string =>
      [
        'export class Audit {}',
        '',
        'export class Gauge {',
        `  constructor(private readonly audit: Audit, count: number, label = '${value}') {}`,
        '',
        '  get level(): number {',
        `    return ${String(value.length)};`,
        '  }',
        '',
        '  set level(value: number) {',
        `    void value, '${value}';`,
        '  }',
        '}',
        '',
        `export const echo = (input) => input + '${value}';`,
        '',
      ].join('\n');

    expect(
      typeInfoOf(
        await graphOf({
          base: { 'src/gauge.ts': source('a') },
          head: { 'src/gauge.ts': source('bb') },
        }),
      ),
    ).toEqual([
      'src/gauge.ts#Gauge.constructor signature-changed in=["Audit","number"] out=[] changed=false',
      'src/gauge.ts#Gauge.level modified in=["number"] out=["number"] changed=false',
      'src/gauge.ts#echo modified in=[] out=[] changed=false',
    ]);
  });

  it('skips `this`, drops `?` and `...`, and finds changed types nested in type arguments', async () => {
    const point = (fields: string): string => `export interface Point {\n${fields}}\n`;
    const load = [
      "import type { Point } from './point';",
      '',
      'export function load(this: unknown, id?: string, ...rest: number[]): Promise<Point> {',
      '  return Promise.resolve({ x: rest.length, y: id === undefined ? 0 : 1 });',
      '}',
      '',
    ].join('\n');

    expect(
      typeInfoOf(
        await graphOf({
          base: { 'src/point.ts': point('  x: number;\n') },
          head: { 'src/point.ts': point('  x: number;\n  y: number;\n'), 'src/load.ts': load },
        }),
      ),
    ).toEqual([
      'src/load.ts#load added in=["string","number[]"] out=["Promise<Point>"] changed=true',
      'src/point.ts#Point signature-changed in=[] out=[] changed=false',
    ]);
  });

  it('resolves a removed symbol’s types on base', async () => {
    const before = [
      'export interface Gone {',
      '  id: string;',
      '}',
      '',
      'export function old(item: Gone): string {',
      '  return item.id;',
      '}',
      '',
    ].join('\n');

    expect(
      typeInfoOf(
        await graphOf({
          base: { 'src/old.ts': before, 'src/keep.ts': '' },
          head: { 'src/keep.ts': '' },
        }),
      ),
    ).toEqual([
      'src/old.ts#Gone removed in=[] out=[] changed=false',
      'src/old.ts#old removed in=["Gone"] out=["string"] changed=true',
    ]);
  });
});

describe('buildChangeGraph: shorthand properties and loose declarators', () => {
  it('resolves a shorthand property through its import, and reports a broken one', async () => {
    const helper = 'export function helper(): number {\n  return 1;\n}\n';
    const wire = [
      "import { helper } from './helper';",
      "import { lost } from './nope';",
      '',
      'export function wire(): object {',
      '  return { helper, lost };',
      '}',
      '',
    ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/helper.ts': helper },
        head: { 'src/helper.ts': helper, 'src/wire.ts': wire },
      }),
    ).toEqual([
      'src/wire.ts#wire reference src/helper.ts#helper',
      'src/wire.ts#wire reference ? lost (unresolved-import)',
    ]);
  });

  it('gives `<module>` no type info, even for an annotated loose declarator', async () => {
    const source = (value: number): string =>
      `export const ok = ${String(value)}, { b }: { b: number } = { b: ${String(value)} };\n`;

    expect(
      typeInfoOf(
        await graphOf({ base: { 'src/loose.ts': source(1) }, head: { 'src/loose.ts': source(2) } }),
      ),
    ).toEqual(['src/loose.ts#<module> modified in=[] out=[] changed=false']);
  });
});

describe('buildChangeGraph: positions', () => {
  function describePositioned(graph: ChangeGraph, from: string): string[] {
    return graph.callSites
      .filter((site) => site.from.qualifiedName === from)
      .map(
        (site) =>
          `${site.from.qualifiedName} -> ${site.to.qualifiedName} ${site.side} ${String(site.line)}:${String(site.column)}`,
      );
  }

  function describeDeclarations(graph: ChangeGraph): string[] {
    return graph.declarations.map(
      (declaration) =>
        `${declaration.symbol.qualifiedName} ${String(declaration.line)}:${String(declaration.column)}`,
    );
  }

  const lib =
    'export function b(): number {\n  return 1;\n}\n\nexport function c(): number {\n  return 2;\n}\n';
  const mainOf = (body: readonly string[]): string =>
    [
      "import { b, c } from './lib';",
      '',
      'export function main(): number {',
      ...body,
      '}',
      '',
    ].join('\n');
  const callsTwice: InMemoryChange = {
    base: { 'src/lib.ts': lib, 'src/main.ts': mainOf(['  return 0;']) },
    head: {
      'src/lib.ts': lib,
      'src/main.ts': mainOf([
        '  const first = b();',
        '  const middle = c();',
        '  return first + middle + b();',
      ]),
    },
  };

  it('gives a call target its first call position, and a changed symbol its declaration', async () => {
    const graph = await graphOf(callsTwice);

    expect(describePositioned(graph, 'main')).toEqual([
      'main -> b head 4:16',
      'main -> c head 5:17',
    ]);
    expect(describeDeclarations(graph)).toEqual(['main 3:0']);
  });

  it('gives a target used as a type and called one entry, at the earlier position', async () => {
    const box = 'export class Box {}\n';
    const make = (body: string): string =>
      `import { Box } from './box';\n\nexport function make(): Box {\n  ${body}\n}\n`;
    const graph = await graphOf({
      base: { 'src/box.ts': box, 'src/make.ts': make('return {};') },
      head: { 'src/box.ts': box, 'src/make.ts': make('return new Box();') },
    });

    expect(describePositioned(graph, 'make')).toEqual(['make -> Box head 3:24']);
  });

  it('gives the same positions for a CRLF checkout as for LF', async () => {
    const crlf = (files: Readonly<Record<string, string>>): Record<string, string> =>
      Object.fromEntries(
        Object.entries(files).map(([path, text]) => [path, text.replace(/\n/g, '\r\n')]),
      );
    const lf = await graphOf(callsTwice);
    const converted = await graphOf({ base: crlf(callsTwice.base), head: crlf(callsTwice.head) });

    expect(converted.declarations).toEqual(lf.declarations);
    expect(converted.callSites).toEqual(lf.callSites);
  });

  it('positions a modified caller’s call to a removed function on base', async () => {
    const graph = await graphOf({
      base: {
        'src/gone.ts': 'export function gone(): void {}\nexport function keep(): void {}\n',
        'src/caller.ts': [
          "import { gone, keep } from './gone';",
          '',
          'export function caller(): void {',
          '  gone();',
          '  keep();',
          '}',
          '',
        ].join('\n'),
      },
      head: {
        'src/gone.ts': 'export function keep(): void {}\n',
        'src/caller.ts': [
          "import { keep } from './gone';",
          '',
          'export function caller(): void {',
          '  keep();',
          '}',
          '',
        ].join('\n'),
      },
    });

    expect(describePositioned(graph, 'caller')).toEqual([
      'caller -> gone base 4:2',
      'caller -> keep head 4:2',
    ]);
  });

  it('gives two declarations starting on one line different columns', async () => {
    const source = (heritage: string, value: number): string =>
      [
        'export class Base {}',
        `export class K${heritage} { m(): number {`,
        `  return ${String(value)};`,
        '} }',
        '',
      ].join('\n');
    const graph = await graphOf({
      base: { 'src/k.ts': source('', 1) },
      head: { 'src/k.ts': source(' extends Base', 2) },
    });

    expect(describeDeclarations(graph)).toEqual(['K 2:0', 'K.m 2:30']);
  });

  it('positions each call in a chain at its own name', async () => {
    const chain =
      'export class Chain {\n  first(): Chain {\n    return this;\n  }\n\n  second(): number {\n    return 1;\n  }\n}\n';
    const run = (body: string): string =>
      `import { Chain } from './chain';\n\nexport function run(x: Chain): number {\n  ${body}\n}\n`;
    const graph = await graphOf({
      base: { 'src/chain.ts': chain, 'src/run.ts': run('return 0;') },
      head: { 'src/chain.ts': chain, 'src/run.ts': run('return x.first().second();') },
    });

    expect(describePositioned(graph, 'run')).toEqual([
      'run -> Chain head 3:23',
      'run -> Chain.first head 4:11',
      'run -> Chain.second head 4:19',
    ]);
  });

  it(
    'gives template edges no call site, and a template its class’s declaration',
    async () => {
      const orders = 'src/app/orders/orders.component.ts';
      const { graph } = await graphFixture('angular-templates', {
        repo: { installed: 'installed' },
      });
      const template = graph.declarations.find(
        (declaration) =>
          declaration.symbol.filePath === orders &&
          declaration.symbol.qualifiedName === 'OrdersComponent.<template>',
      );

      expect(
        graph.callSites.filter((site) => site.from.qualifiedName === 'OrdersComponent.<template>'),
      ).toEqual([]);
      expect(template).toBeDefined();
      expect(template?.line).toBeGreaterThan(1);
    },
    FIXTURE_TIMEOUT * 2,
  );
});
