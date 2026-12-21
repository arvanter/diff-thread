import { describe, expect, it } from 'vitest';
import {
  buildChangeGraph,
  findEntryPoints,
  mapHunksToSymbols,
  orderStories,
  type ChangeGraph,
} from '../src/pipeline/index.js';
import type { Edge } from '../src/types/index.js';
import { inMemoryChange, type InMemoryChange } from './helpers/in-memory-change.js';
import { graphFixture } from './helpers/map-fixture.js';
import { describeStories } from './helpers/story-graph.js';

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

  it('links a class without a constructor to the nearest constructor up its chain, and `new` still to the class', async () => {
    const bases = [
      'export class Root {',
      '  constructor(readonly level: number) {}',
      '}',
      '',
      'export class Plain {}',
      '',
      'export class Middle extends Root {',
      '  constructor() {',
      '    super(1);',
      '  }',
      '}',
      '',
    ].join('\n');
    const subclasses = [
      "import { Middle, Plain, Root } from './bases';",
      '',
      'export class One extends Root {}',
      '',
      'export class Two extends One {}',
      '',
      'export class BelowMiddle extends Middle {}',
      '',
      'export class NoConstructor extends Plain {}',
      '',
      'export function build(): void {',
      '  new One(1);',
      '  new Two(2);',
      '}',
      '',
    ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/bases.ts': bases },
        head: { 'src/bases.ts': bases, 'src/subclasses.ts': subclasses },
      }),
    ).toEqual([
      'src/subclasses.ts#BelowMiddle type-usage src/bases.ts#Middle',
      'src/subclasses.ts#BelowMiddle call src/bases.ts#Middle.constructor',
      'src/subclasses.ts#NoConstructor type-usage src/bases.ts#Plain',
      'src/subclasses.ts#One type-usage src/bases.ts#Root',
      'src/subclasses.ts#One call src/bases.ts#Root.constructor',
      'src/subclasses.ts#Two call src/bases.ts#Root.constructor',
      'src/subclasses.ts#Two type-usage src/subclasses.ts#One',
      'src/subclasses.ts#build call src/subclasses.ts#One',
      'src/subclasses.ts#build call src/subclasses.ts#Two',
    ]);
  });

  it('links `super(...)` into a base without a constructor to that base, abstract or not, with no gap', async () => {
    const bases = [
      'export abstract class Shape {}',
      '',
      'export class Root {',
      '  constructor(readonly level: number) {}',
      '}',
      '',
      'export class Empty extends Root {}',
      '',
    ].join('\n');
    const derived = (value: number): string =>
      [
        "import { Empty, Shape } from './bases';",
        '',
        'export class Square extends Shape {',
        '  constructor() {',
        '    super();',
        `    void ${String(value)};`,
        '  }',
        '}',
        '',
        'export class Leaf extends Empty {',
        '  constructor() {',
        '    super(1);',
        `    void ${String(value)};`,
        '  }',
        '}',
        '',
      ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/bases.ts': bases, 'src/derived.ts': derived(1) },
        head: { 'src/bases.ts': bases, 'src/derived.ts': derived(2) },
      }),
    ).toEqual([
      'src/derived.ts#Leaf.constructor call src/bases.ts#Empty',
      'src/derived.ts#Square.constructor call src/bases.ts#Shape',
    ]);
  });

  it('follows a mixin, parentheses, a variable, a union and a `typeof` parameter to the constructor their type gives', async () => {
    const lib = [
      'export class Root {',
      '  constructor(readonly level: number) {}',
      '}',
      '',
      'export class Other {',
      '  constructor(readonly name: string) {}',
      '}',
      '',
      'export type Constructor = new (...args: any[]) => object;',
      '',
      'export function mixin<T extends Constructor>(Base: T) {',
      '  return class extends Base {',
      '    tagged = true;',
      '  };',
      '}',
      '',
      'export function mixinWithConstructor<T extends Constructor>(Base: T) {',
      '  return class extends Base {',
      '    constructor(...args: any[]) {',
      '      super(...args);',
      '    }',
      '  };',
      '}',
      '',
      'export const Held = Root;',
      '',
      'export declare const flag: boolean;',
      '',
    ].join('\n');
    const forms = [
      "import { flag, Held, mixin, mixinWithConstructor, Other, Root } from './lib';",
      '',
      'export class FromMixin extends mixin(Root) {}',
      '',
      'export class FromOwnMixin extends mixinWithConstructor(Root) {}',
      '',
      'export class FromParens extends (Root) {}',
      '',
      'export class FromHeld extends Held {}',
      '',
      'export class FromUnion extends (flag ? Root : Other) {}',
      '',
      'export function typedMixin(Base: typeof Root) {',
      '  return class extends Base {};',
      '}',
      '',
    ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/lib.ts': lib },
        head: { 'src/lib.ts': lib, 'src/forms.ts': forms },
      }),
    ).toEqual([
      'src/forms.ts#FromHeld type-usage src/lib.ts#Held',
      'src/forms.ts#FromHeld call src/lib.ts#Root.constructor',
      'src/forms.ts#FromMixin reference src/lib.ts#Root',
      'src/forms.ts#FromMixin call src/lib.ts#Root.constructor',
      'src/forms.ts#FromMixin call src/lib.ts#mixin',
      'src/forms.ts#FromOwnMixin reference src/lib.ts#Root',
      'src/forms.ts#FromOwnMixin call src/lib.ts#Root.constructor',
      'src/forms.ts#FromOwnMixin call src/lib.ts#mixinWithConstructor',
      'src/forms.ts#FromParens reference src/lib.ts#Root',
      'src/forms.ts#FromParens call src/lib.ts#Root.constructor',
      'src/forms.ts#FromUnion reference src/lib.ts#Other',
      'src/forms.ts#FromUnion call src/lib.ts#Other.constructor',
      'src/forms.ts#FromUnion reference src/lib.ts#Root',
      'src/forms.ts#FromUnion call src/lib.ts#Root.constructor',
      'src/forms.ts#FromUnion reference src/lib.ts#flag',
      'src/forms.ts#typedMixin reference src/lib.ts#Root',
      'src/forms.ts#typedMixin call src/lib.ts#Root.constructor',
    ]);
  });

  it('gives one gap, with its reason, for each base whose constructor is not known', async () => {
    const constrained = [
      'export type PackageConstructor = new (...args: any[]) => object;',
      '',
    ].join('\n');
    const packages = {
      'node_modules/constrained/package.json': '{ "name": "constrained", "types": "index.d.ts" }',
      'node_modules/constrained/index.d.ts': constrained,
    };
    const lib = [
      "import { Missing } from './missing';",
      '',
      'export declare const anyBase: any;',
      '',
      'export declare function anyFactory(): any;',
      '',
      'export class Root {',
      '  constructor(readonly level: number) {}',
      '}',
      '',
      'export class FromMissing extends Missing {}',
      '',
      'export interface Shape {',
      '  area(): number;',
      '}',
      '',
      'export declare const typed: new () => Shape;',
      '',
      'export type Constructor = new (...args: any[]) => object;',
      '',
      'export function same<T>(Base: T): T {',
      '  return Base;',
      '}',
      '',
    ].join('\n');
    const gaps = [
      "import type { PackageConstructor } from 'constrained';",
      "import { Missing } from './missing';",
      "import { anyBase, anyFactory, FromMissing, Root, same, typed, type Constructor } from './lib';",
      '',
      'export class FromAny extends anyBase {}',
      '',
      'export class FromCast extends (Root as any) {}',
      '',
      'export class FromAnyFactory extends anyFactory() {}',
      '',
      'export class FromBrokenImport extends Missing {}',
      '',
      'export class BelowBrokenImport extends FromMissing {}',
      '',
      'export class FromSameMissing extends same(Missing) {}',
      '',
      'export class FromConstructorType extends typed {}',
      '',
      'export function inside<T extends Constructor>(Base: T) {',
      '  return class extends Base {};',
      '}',
      '',
      'export function insideWithConstructor<T extends Constructor>(Base: T) {',
      '  return class extends Base {',
      '    constructor(...args: any[]) {',
      '      super(...args);',
      '    }',
      '  };',
      '}',
      '',
      'export function insidePackageConstraint<T extends PackageConstructor>(Base: T) {',
      '  return class extends Base {};',
      '}',
      '',
    ].join('\n');

    expect(
      await edgesOf({
        base: { ...packages, 'src/lib.ts': lib },
        head: { ...packages, 'src/lib.ts': lib, 'src/gaps.ts': gaps },
        outsideProject: Object.keys(packages),
      }),
    ).toEqual([
      'src/gaps.ts#BelowBrokenImport type-usage src/lib.ts#FromMissing',
      'src/gaps.ts#BelowBrokenImport call ? extends FromMissing (unresolved-import)',
      'src/gaps.ts#FromAny type-usage src/lib.ts#anyBase',
      'src/gaps.ts#FromAny call ? extends anyBase (any-typed)',
      'src/gaps.ts#FromAnyFactory call src/lib.ts#anyFactory',
      'src/gaps.ts#FromAnyFactory call ? extends anyFactory(...) (any-typed)',
      'src/gaps.ts#FromBrokenImport type-usage ? Missing (unresolved-import)',
      'src/gaps.ts#FromCast reference src/lib.ts#Root',
      'src/gaps.ts#FromCast call ? extends (Root as any) (any-typed)',
      'src/gaps.ts#FromConstructorType type-usage src/lib.ts#typed',
      'src/gaps.ts#FromConstructorType call ? extends typed (interface-member)',
      'src/gaps.ts#FromSameMissing call src/lib.ts#same',
      'src/gaps.ts#FromSameMissing reference ? Missing (unresolved-import)',
      'src/gaps.ts#inside type-usage src/lib.ts#Constructor',
      'src/gaps.ts#inside call ? extends Base (callback-parameter)',
      'src/gaps.ts#insidePackageConstraint call ? extends Base (callback-parameter)',
      'src/gaps.ts#insideWithConstructor type-usage src/lib.ts#Constructor',
      'src/gaps.ts#insideWithConstructor call ? super(...) (callback-parameter)',
    ]);
  });

  it('gives no edge and no gap for a base from a package or the standard library', async () => {
    const typedPackage = [
      'export declare class PackageBase {',
      '  constructor(name: string);',
      '}',
      '',
      'export declare class PackageChild extends PackageBase {}',
      '',
      'export declare function packageMixin<T extends new (...args: any[]) => object>(',
      '  Base: T,',
      '): T & (new (...args: any[]) => { tag: string });',
      '',
    ].join('\n');
    const packages = {
      'node_modules/typed/package.json': '{ "name": "typed", "types": "index.d.ts" }',
      'node_modules/typed/index.d.ts': typedPackage,
      'node_modules/untyped/package.json': '{ "name": "untyped", "main": "index.js" }',
      'node_modules/untyped/index.js': 'exports.Base = class {};\n',
    };
    const lib = 'export class Plain {}\n';
    const users = [
      "import { PackageBase, PackageChild, packageMixin } from 'typed';",
      "import { Base } from 'untyped';",
      "import { Plain } from './lib';",
      '',
      'export class FromPackage extends PackageBase {}',
      '',
      'export class FromPackageChild extends PackageChild {}',
      '',
      'export class FromPackageMixin extends packageMixin(Plain) {}',
      '',
      'export class FromUntyped extends Base {}',
      '',
      'export class AppError extends Error {}',
      '',
    ].join('\n');

    expect(
      await edgesOf({
        base: { ...packages, 'src/lib.ts': lib },
        head: { ...packages, 'src/lib.ts': lib, 'src/users.ts': users },
        outsideProject: Object.keys(packages),
      }),
    ).toEqual(['src/users.ts#FromPackageMixin reference src/lib.ts#Plain']);
  });

  it('keeps the gap of an `any` base that only uses a package, and gives an undeclared base one gap', async () => {
    const packages = {
      'node_modules/untyped/package.json': '{ "name": "untyped", "main": "index.js" }',
      'node_modules/untyped/index.js': 'exports.helper = 1;\nexports.wrap = (base) => base;\n',
    };
    const lib = [
      'export class Plain {}',
      '',
      'export function makeBase(input: unknown): any {',
      '  return input;',
      '}',
      '',
    ].join('\n');
    const users = [
      "import { helper, wrap } from 'untyped';",
      "import { Plain, makeBase } from './lib';",
      '',
      'export class FromAnyFactory extends makeBase(helper) {}',
      '',
      'export class FromPackageWrap extends wrap(Plain) {}',
      '',
      '// @ts-expect-error the base is not declared anywhere',
      'export class FromUndeclared extends Undeclared {}',
      '',
    ].join('\n');

    expect(
      await edgesOf({
        base: { ...packages, 'src/lib.ts': lib },
        head: { ...packages, 'src/lib.ts': lib, 'src/users.ts': users },
        outsideProject: Object.keys(packages),
      }),
    ).toEqual([
      'src/users.ts#FromAnyFactory call src/lib.ts#makeBase',
      'src/users.ts#FromAnyFactory call ? extends makeBase(...) (any-typed)',
      'src/users.ts#FromPackageWrap reference src/lib.ts#Plain',
      'src/users.ts#FromUndeclared type-usage ? Undeclared (no-symbol)',
    ]);
  });

  it('follows a JavaScript class under allowJs by the same rules', async () => {
    const lib = [
      'export class Root {',
      '  constructor(level) {',
      '    this.level = level;',
      '  }',
      '}',
      '',
    ].join('\n');
    const users = [
      "import { Root } from './lib.js';",
      '',
      'export class One extends Root {}',
      '',
      'export class Two extends One {}',
      '',
    ].join('\n');

    expect(
      await edgesOf({
        base: { 'src/lib.js': lib },
        head: { 'src/lib.js': lib, 'src/users.js': users },
        compilerOptions: { allowJs: true },
      }),
    ).toEqual([
      'src/users.js#One type-usage src/lib.js#Root',
      'src/users.js#One call src/lib.js#Root.constructor',
      'src/users.js#Two call src/lib.js#Root.constructor',
      'src/users.js#Two type-usage src/users.js#One',
    ]);
  });

  it('ends on a cycle, a cycle holding a constructor, self-extension and `extends null`', async () => {
    const cycles = [
      'export class CycleA extends CycleB {}',
      '',
      'export class CycleB extends CycleA {}',
      '',
      'export class HoldsConstructor extends Closing {',
      '  constructor() {',
      '    super();',
      '  }',
      '}',
      '',
      'export class Closing extends HoldsConstructor {}',
      '',
      'export class Self extends Self {}',
      '',
      'export class NullBase extends null {}',
      '',
    ].join('\n');

    expect(await edgesOf({ base: {}, head: { 'src/cycles.ts': cycles } })).toEqual([
      'src/cycles.ts#Closing type-usage src/cycles.ts#HoldsConstructor',
      'src/cycles.ts#Closing call src/cycles.ts#HoldsConstructor.constructor',
      'src/cycles.ts#CycleA type-usage src/cycles.ts#CycleB',
      'src/cycles.ts#CycleB type-usage src/cycles.ts#CycleA',
      'src/cycles.ts#HoldsConstructor type-usage src/cycles.ts#Closing',
      'src/cycles.ts#HoldsConstructor.constructor call src/cycles.ts#Closing',
    ]);
  });

  it('orders the stories the same way when the class and its inherited constructor share a position', async () => {
    const classes = [
      'export class Root {',
      '  constructor(readonly level: number) {}',
      '}',
      '',
      'export class Leaf extends Root {}',
      '',
    ].join('\n');

    const storiesOf = async (): Promise<string[][]> => {
      const { projects, files } = inMemoryChange({ base: {}, head: { 'src/classes.ts': classes } });
      const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });
      const graph = await buildChangeGraph({ projects, files, changes, linkedResources });
      const entryPoints = findEntryPoints({ changes, graph });

      return describeStories(orderStories({ entryPoints, changes, graph }));
    };

    const first = await storiesOf();

    expect(await storiesOf()).toEqual(first);
    expect(first).toEqual([
      ['src/classes.ts#Leaf', '  src/classes.ts#Root', '  src/classes.ts#Root.constructor'],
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
      'src/panel.ts#Panel.run reference src/panel.ts#Panel.audit',
      'src/panel.ts#Panel.run reference src/panel.ts#Panel.store',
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

  it('gives the same hint for a gap whose `extends` expression spans lines', async () => {
    const source = [
      'export class Root {}',
      '',
      'export class FromCast extends (Root as',
      '  any) {}',
      '',
    ].join('\n');
    const crlf = source.replace(/\n/g, '\r\n');
    const lf = await edgesOf({ base: {}, head: { 'src/cast.ts': source } });

    expect(lf).toEqual([
      'src/cast.ts#FromCast reference src/cast.ts#Root',
      'src/cast.ts#FromCast call ? extends (Root as any) (any-typed)',
    ]);
    expect(await edgesOf({ base: {}, head: { 'src/cast.ts': crlf } })).toEqual(lf);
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
    ).toEqual([
      'src/constants.ts#<module> call src/compute.ts#compute',
      'src/constants.ts#B call src/compute.ts#compute',
    ]);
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

      expect(edges.filter((edge) => edge.startsWith('src/temperature.ts#'))).toEqual([
        'src/temperature.ts#Thermometer.fahrenheit reference src/temperature.ts#Thermometer.celsius',
      ]);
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
        'src/user-service.ts#UserService.activeCount reference src/user-service.ts#UserService.store',
        'src/user-service.ts#UserService.activeCount call ? this.store.users$.pipe(...) (interface-member)',
        'src/user-service.ts#UserService.users$ call src/rx.ts#map',
        'src/user-service.ts#UserService.users$ reference src/user-service.ts#UserService.store',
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
    ).toEqual([
      'src/loose.ts#<module> modified in=[] out=[] changed=false',
      'src/loose.ts#ok modified in=[] out=[] changed=false',
    ]);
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

const MEMBERS = [
  'export interface Settings {',
  '  depth: number;',
  '}',
  '',
  'export enum Color {',
  '  Red,',
  '  Blue,',
  '}',
  '',
  'export class Service {',
  "  static label = 'static';",
  '  limit = 1;',
  "  label = 'instance';",
  "  'max-size' = 2;",
  '  nested = new Inner();',
  '  onChange!: () => void;',
  '',
  '  constructor(readonly port: number) {}',
  '',
  '  get size(): number {',
  '    return 3;',
  '  }',
  '',
  '  set level(value: number) {}',
  '',
  '  run(): void {}',
  '}',
  '',
  'export class Inner {',
  '  limit = 4;',
  '}',
  '',
  'export class Box<T> {',
  '  value!: T;',
  '}',
  '',
  'export class Dict {',
  '  [name: string]: number;',
  '}',
  '',
  'export class List extends Array<string> {}',
  '',
].join('\n');

const crlfOf = (text: string): string => text.replace(/\n/g, '\r\n');

async function usesIn(
  parameters: string,
  body: string,
  convert: (text: string) => string = (text) => text,
): Promise<string[]> {
  const members = convert(MEMBERS);
  const use = convert(
    [
      "import { Box, Color, Dict, Inner, List, Service, Settings } from './members';",
      "import { shout, Remote } from 'remote';",
      '',
      `export async function use(${parameters}): Promise<void> {`,
      `  ${body}`,
      '}',
      '',
    ].join('\n'),
  );
  const unchanged = {
    'node_modules/remote/package.json': '{ "name": "remote", "types": "index.d.ts" }',
    'node_modules/remote/index.d.ts':
      'export declare const shout: string;\nexport declare class Remote {\n  volume: number;\n}\n',
    'src/members.ts': members,
  };
  const edges = await edgesOf({
    base: unchanged,
    head: { ...unchanged, 'src/use.ts': use },
    outsideProject: ['node_modules/remote/index.d.ts', 'node_modules/remote/package.json'],
  });

  return edges
    .filter((edge) => !edge.includes(' type-usage '))
    .map((edge) => edge.replace('src/use.ts#use ', '').replace('src/members.ts#', ''));
}

describe('buildChangeGraph: uses of properties, accessors and enums', () => {
  it.each([
    ['a property', 'void service.limit;', 'Service.limit'],
    ['a getter', 'void service.size;', 'Service.size'],
    ['a static property', 'void Service.label;', 'Service.static.label'],
    ['an instance property named like a static one', 'void service.label;', 'Service.label'],
    ['a property through optional chaining', 'void service?.limit;', 'Service.limit'],
    ['an assignment', 'service.limit = 2;', 'Service.limit'],
    ['an increment', 'service.limit++;', 'Service.limit'],
    ['a setter write', 'service.level = 2;', 'Service.level'],
    ['an enum member', 'void Color.Red;', 'Color'],
    ['an enum member by literal key', "void Color['Red'];", 'Color'],
    ['an enum member by run-time key', 'void Color[key];', 'Color'],
    ['a whole enum', 'void Object.keys(Color);', 'Color'],
  ])('links %s', async (_form, body, target) => {
    const edges = await usesIn('service: Service, key: string', body);

    expect(edges.filter((edge) => edge !== 'reference Service')).toEqual([`reference ${target}`]);
  });

  it.each([
    ['an interface field', 'void settings.depth;'],
    ['a constructor parameter property', 'void service.port;'],
    ['a package property', 'void remote.volume;'],
    ['a lib property', 'void key.length;'],
    ['a member of an any value', 'void loose.limit;'],
  ])('gives no edge for %s', async (_form, body) => {
    const parameters =
      'service: Service, settings: Settings, remote: Remote, key: string, loose: any';

    expect(await usesIn(parameters, body)).toEqual([]);
  });

  it.each([
    ['access', 'shape: Service | Inner', 'void shape.limit;'],
    ['a literal key', 'shape: Service | Inner', "void shape['limit'];"],
    ['shorthand destructuring', 'shape: Service | Inner', 'const { limit } = shape;'],
    ['renamed destructuring', 'shape: Service | Inner', 'const { limit: most } = shape;'],
    ['access on a mapped type in it', 'shape: Readonly<Service> | Inner', 'void shape.limit;'],
    [
      'shorthand on a mapped type in it',
      'shape: Readonly<Service> | Inner',
      'const { limit } = shape;',
    ],
    [
      'access on an intersection in it',
      'shape: (Service & { limit: number }) | Inner',
      'void shape.limit;',
    ],
  ])('links a union receiver to every class by %s', async (_form, parameters, body) => {
    expect(await usesIn(parameters, body)).toEqual([
      'reference Inner.limit',
      'reference Service.limit',
    ]);
  });

  it.each([
    ['a class', 'shape?: Service', ['Service.limit']],
    ['a union', 'shape?: Service | Inner', ['Inner.limit', 'Service.limit']],
  ])(
    'links a literal key behind ?. on %s that may be undefined',
    async (_form, parameters, targets) => {
      expect(await usesIn(parameters, "void shape?.['limit'];")).toEqual(
        targets.map((target) => `reference ${target}`),
      );
    },
  );

  it.each(['void shape.limit;', "void shape['limit'];", 'const { limit } = shape;'])(
    'links a type parameter bounded by a union to every class: %s',
    async (body) => {
      const source = [
        "import { Inner, Service } from './members';",
        '',
        'export function use<T extends Service | Inner>(shape: T): void {',
        `  ${body}`,
        '}',
        '',
      ].join('\n');
      const edges = await edgesOf({
        base: { 'src/members.ts': MEMBERS },
        head: { 'src/members.ts': MEMBERS, 'src/use.ts': source },
      });

      expect(edges.filter((edge) => edge.includes(' reference '))).toEqual([
        'src/use.ts#use reference src/members.ts#Inner.limit',
        'src/use.ts#use reference src/members.ts#Service.limit',
      ]);
    },
  );

  it('links only the class of a union of a class and an interface', async () => {
    expect(
      await usesIn(
        'shape: Service | { limit: number }',
        'void shape.limit;\n  const { limit } = shape;',
      ),
    ).toEqual(['reference Service.limit']);
  });

  it('links a method used as a value to every class of a union', async () => {
    const shapes =
      'export class Circle {\n  draw(): void {}\n}\n\nexport class Square {\n  draw(): void {}\n}\n';
    const use =
      "import type { Circle, Square } from './shapes';\n\nexport function use(shape: Circle | Square): unknown {\n  return shape.draw;\n}\n";
    const edges = await edgesOf({
      base: { 'src/shapes.ts': shapes },
      head: { 'src/shapes.ts': shapes, 'src/use.ts': use },
    });

    expect(edges.filter((edge) => edge.includes(' reference '))).toEqual([
      'src/use.ts#use reference src/shapes.ts#Circle.draw',
      'src/use.ts#use reference src/shapes.ts#Square.draw',
    ]);
  });

  it('links the class member when an interface merged with the class declares it first', async () => {
    const merged =
      'export interface Merged {\n  limit: number;\n}\n\nexport class Merged {\n  limit = 1;\n}\n';
    const use =
      "import { Merged } from './merged';\n\nexport function use(merged: Merged): unknown {\n  return merged.limit;\n}\n";
    const edges = await edgesOf({
      base: { 'src/merged.ts': merged },
      head: { 'src/merged.ts': merged, 'src/use.ts': use },
    });

    expect(edges).toContain('src/use.ts#use reference src/merged.ts#Merged.limit');
  });

  it.each(['src/a.test.ts', 'src/z.test.ts'])(
    'links the class member when a global interface in %s declares it too',
    async (testFile) => {
      const widgetClass = { 'src/m.ts': 'class Widget {\n  limit = 1;\n}\n' };
      const widgetInterface = { [testFile]: 'interface Widget {\n  limit: number;\n}\n' };
      const declarations =
        testFile < 'src/m.ts'
          ? { ...widgetInterface, ...widgetClass }
          : { ...widgetClass, ...widgetInterface };
      const use = 'function use(widget: Widget): number {\n  return widget.limit;\n}\n';

      expect(
        await edgesOf({ base: declarations, head: { ...declarations, 'src/use.ts': use } }),
      ).toContain('src/use.ts#use reference src/m.ts#Widget.limit');
    },
  );

  it('gives no edge for a member of a local class or a class expression', async () => {
    const use = [
      'export const Made = class {',
      '  limit = 1;',
      '};',
      '',
      'export function use(made: InstanceType<typeof Made>): number {',
      '  class Local {',
      '    limit = 2;',
      '  }',
      '',
      '  return new Local().limit + made.limit;',
      '}',
      '',
    ].join('\n');

    expect(await edgesOf({ base: {}, head: { 'src/use.ts': use } })).toEqual([
      'src/use.ts#use reference src/use.ts#Made',
    ]);
  });
});

describe('buildChangeGraph: forms of member use', () => {
  it.each([
    ['a literal key', "void service['limit'];", ['Service.limit']],
    ['a quoted property name', "void service['max-size'];", ['Service.max-size']],
    ['shorthand destructuring', 'const { limit } = service;', ['Service.limit']],
    ['a default in a pattern', 'const { limit = 5 } = service;', ['Service.limit']],
    ['renamed destructuring', 'const { limit: most } = service;', ['Service.limit']],
    [
      'a nested pattern',
      'const { nested: { limit } } = service;',
      ['Inner.limit', 'Service.nested'],
    ],
    ['a pattern in for…of', 'for (const { limit } of [service]) void limit;', ['Service.limit']],
    ['a pattern in a callback', '[service].map(({ limit }) => limit);', ['Service.limit']],
    ['a generic class', 'void box.value;', ['Box.value']],
    ['a mapped type', 'void partial.limit;', ['Service.limit']],
    ['a rest element', 'const { ...rest } = service;', []],
    ['a quoted key in a pattern', "const { 'limit': most } = service;", ['Service.limit']],
    [
      'a literal key in brackets in a pattern',
      "const { ['limit']: most } = service;",
      ['Service.limit'],
    ],
  ])('handles %s', async (_form, body, targets) => {
    const name = (target: string): string =>
      target === 'Service.max-size' ? "reference Service.'max-size'" : `reference ${target}`;

    expect(
      await usesIn('service: Service, box: Box<number>, partial: Partial<Service>', body),
    ).toEqual(targets.map(name));
  });

  it('links a destructured parameter, and a private name under the same rules', async () => {
    const source = [
      'export class Vault {',
      '  #secret = 1;',
      '',
      '  open(): number {',
      '    return this.#secret;',
      '  }',
      '',
      '  holds(other: object): boolean {',
      '    return #secret in other;',
      '  }',
      '',
      '  #turn(): void {}',
      '',
      '  shut(): void {',
      '    this.#turn();',
      '  }',
      '}',
      '',
      'export class Plain {',
      '  limit = 1;',
      '}',
      '',
      'export function use({ limit }: Plain): number {',
      '  return limit;',
      '}',
      '',
    ].join('\n');

    expect(await edgesOf({ base: {}, head: { 'src/vault.ts': source } })).toEqual([
      'src/vault.ts#Vault.holds reference src/vault.ts#Vault.#secret',
      'src/vault.ts#Vault.open reference src/vault.ts#Vault.#secret',
      'src/vault.ts#Vault.shut call src/vault.ts#Vault.#turn',
      'src/vault.ts#use type-usage src/vault.ts#Plain',
      'src/vault.ts#use reference src/vault.ts#Plain.limit',
    ]);
  });

  it('links a function destructured from a dynamic import through its re-export', async () => {
    const unchanged = {
      'src/helper.ts': 'export function helper(): void {}\n',
      'src/barrel.ts': "export { helper } from './helper';\n",
    };
    const use =
      "export async function use(): Promise<unknown> {\n  const { helper } = await import('./barrel');\n\n  return helper;\n}\n";

    expect(await edgesOf({ base: unchanged, head: { ...unchanged, 'src/use.ts': use } })).toEqual([
      'src/use.ts#use reference src/helper.ts#helper',
    ]);
  });

  it.each([
    ['onChange!()', 'service.onChange!();', 'call ? service.onChange!(...) (callback-property)'],
    ['a parenthesised property', '(service.limit as never as () => void)();', undefined],
    ['a parenthesised method', '(service.run)();', 'call Service.run'],
    ['a parenthesised property call', '(service.limit)();', 'call Service.limit'],
    [
      'a run-time key with !',
      'service[key]!();',
      'call ? service[key]!(...) (dynamic-property-access)',
    ],
  ])('counts a wrapped callee once: %s', async (_form, body, expected) => {
    const edges = await usesIn('service: Service, key: string', body);

    if (expected === undefined) {
      expect(edges).toContain('reference Service.limit');
    } else {
      expect(edges).toEqual([expected]);
    }
  });

  it.each([
    ['a class instance', 'void service[key];', 'service[key]'],
    ['a generic class instance', 'void box[key];', 'box[key]'],
    ['a union with a class in it', 'void either[key];', 'either[key]'],
    ['an intersection', 'void both[key];', 'both[key]'],
    ['a write', 'service[key] = 1;', 'service[key]'],
    ['a constant key', "const NAME = 'limit';\n  void service[NAME];", 'service[NAME]'],
    ['a computed key in a pattern', 'const { [key]: found } = service;', 'service[key]'],
    [
      'a computed key in an assignment pattern',
      'let found: unknown;\n  ({ [key]: found } = service);',
      'service[key]',
    ],
    [
      'a computed key with no initializer',
      'for (const { [key]: found } of services) void found;',
      '[key]',
    ],
  ])('lists a run-time key on %s', async (_form, body, hint) => {
    const parameters =
      'key: string, service: Service, box: Box<number>, either: Service | Settings, both: Service & Settings, services: Service[]';

    expect(await usesIn(parameters, body)).toEqual([
      `reference ? ${hint} (dynamic-property-access)`,
    ]);
  });

  it.each([
    ['a parameter', '{ [key]: found }: Service = SPARE', 'return found;'],
    [
      'a nested pattern',
      'outer: { service?: Service }',
      'const { service: { [key]: found } = SPARE } = outer;\n\n  return found;',
    ],
  ])('does not name the default value as the receiver in %s', async (_form, parameter, body) => {
    const source = `import { Service } from './members';\n\ndeclare const key: keyof Service;\ndeclare const SPARE: Service;\n\nexport function use(${parameter}): unknown {\n  ${body}\n}\n`;
    const edges = await edgesOf({
      base: { 'src/members.ts': MEMBERS },
      head: { 'src/members.ts': MEMBERS, 'src/use.ts': source },
    });

    expect(edges.filter((edge) => edge.includes(' ? '))).toEqual([
      'src/use.ts#use reference ? [key] (dynamic-property-access)',
    ]);
  });

  it('lists a run-time key on `this` and on a bounded type parameter', async () => {
    const source = [
      'export class Service {',
      '  read(key: string): unknown {',
      '    return this[key];',
      '  }',
      '}',
      '',
      'export function use<T extends Service>(service: T, key: string): unknown {',
      '  return service[key];',
      '}',
      '',
    ].join('\n');
    const edges = await edgesOf({ base: {}, head: { 'src/service.ts': source } });

    expect(edges.filter((edge) => !edge.includes(' type-usage '))).toEqual([
      'src/service.ts#Service.read reference ? this[key] (dynamic-property-access)',
      'src/service.ts#use reference ? service[key] (dynamic-property-access)',
    ]);
  });

  it.each([
    ['a class with an index signature', 'dict: Dict', 'void dict[key];'],
    ['a class that inherits one', 'list: List', 'void list[index];'],
    ['a mapped type', 'partial: Partial<Service>', 'void partial[key];'],
    ['an interface', 'settings: Settings', 'void settings[key];'],
    ['an array', 'items: Service[]', 'void items[index];'],
    ['a record', 'table: Record<string, Service>', 'void table[key];'],
    [
      'a class intersected with a record',
      'both: Service & Record<string, unknown>',
      'void both[key];',
    ],
    ['an any value', 'loose: any', 'void loose[key];'],
    ['a package class', 'remote: Remote', 'void remote[key];'],
    [
      'a record in an assignment pattern',
      'table: Record<string, Service>',
      'let found: unknown;\n  ({ [key]: found } = table);',
    ],
    ['an object literal', 'service: Service', 'void { [key]: service };'],
  ])('does not list a run-time key on %s', async (_form, parameter, body) => {
    expect(await usesIn(`key: string, index: number, ${parameter}`, body)).toEqual([]);
  });

  it('links the class, and lists nothing, for a run-time key on the class itself', async () => {
    expect(await usesIn('key: string', 'void Service[key];')).toEqual(['reference Service']);
  });

  it('gives the same edges and hints for a CRLF checkout as for LF', async () => {
    const body = [
      "void service['limit'];",
      '  void service[',
      '    key',
      '  ];',
      '  const {',
      '    size,',
      '    [key',
      "      + '']: found,",
      '  } = service;',
    ].join('\n');
    const parameters = 'service: Service, key: string';
    const lf = await usesIn(parameters, body);

    expect(lf).toEqual([
      'reference Service.limit',
      'reference Service.size',
      "reference ? service[key + ''] (dynamic-property-access)",
      'reference ? service[key] (dynamic-property-access)',
    ]);
    expect(await usesIn(parameters, body, crlfOf)).toEqual(lf);
  });

  it('positions a member use at its name, key or binding', async () => {
    const use = [
      "import { Service } from './members';",
      '',
      'export function use(service: Service): void {',
      '  void service.limit;',
      "  void service['max-size'];",
      '  const { size } = service;',
      '}',
      '',
    ].join('\n');
    const graph = await graphOf({
      base: { 'src/members.ts': MEMBERS },
      head: { 'src/members.ts': MEMBERS, 'src/use.ts': use },
    });

    expect(
      graph.callSites
        .filter((site) => site.to.qualifiedName !== 'Service')
        .map((site) => `${site.to.qualifiedName} ${String(site.line)}:${String(site.column)}`),
    ).toEqual(["Service.'max-size' 5:15", 'Service.limit 4:15', 'Service.size 6:10']);
  });
});

describe('buildChangeGraph: dotted names', () => {
  const lines = (...text: string[]): string => [...text, ''].join('\n');
  const ns = lines(
    'export class Base<T = number> {',
    '  value?: T;',
    '}',
    'export interface Shape {',
    '  size: number;',
    '}',
    'export namespace inner {',
    '  export class Deep {}',
    '}',
    'export function mixin<C extends new () => object>(base: C): C {',
    '  return base;',
    '}',
    'export function make<T>(): T[] {',
    '  return [];',
    '}',
  );
  const main = (declaration: string): string =>
    lines(
      "import * as ns from './ns';",
      "import { Base, Shape, inner, make, mixin } from './ns';",
      '',
      declaration,
    );

  async function edgesFromK(declaration: string): Promise<string[]> {
    const edges = await edgesOf({
      base: { 'src/ns.ts': ns, 'src/main.ts': main('export const K = 0;') },
      head: { 'src/ns.ts': ns, 'src/main.ts': main(declaration) },
    });

    return edges
      .filter((edge) => edge.startsWith('src/main.ts#K '))
      .map((edge) => edge.slice('src/main.ts#K '.length));
  }

  it.each([
    ['export class K extends Base {}', 'type-usage src/ns.ts#Base'],
    ['export class K extends ns.Base {}', 'type-usage src/ns.ts#Base'],
    ['export class K extends ns.Base<string> {}', 'type-usage src/ns.ts#Base'],
    ['export class K extends inner.Deep {}', 'type-usage src/ns.ts#inner.Deep'],
    ['export class K extends ns.inner.Deep {}', 'type-usage src/ns.ts#inner.Deep'],
    ['export const K = class extends ns.Base {};', 'type-usage src/ns.ts#Base'],
    ['export class K implements ns.Base { value?: number; }', 'type-usage src/ns.ts#Base'],
    ['export class K implements ns.Shape { size = 1; }', 'type-usage src/ns.ts#Shape'],
    ['export interface K extends ns.Base {}', 'type-usage src/ns.ts#Base'],
    ['export interface K extends ns.Shape {}', 'type-usage src/ns.ts#Shape'],
  ])('links `%s` to what it extends or implements once, as a type', async (declaration, edge) => {
    expect(await edgesFromK(declaration)).toEqual([edge]);
  });

  it.each([
    ['export type K = typeof Base;', 'reference src/ns.ts#Base'],
    ['export type K = typeof ns.Base;', 'reference src/ns.ts#Base'],
    ['export type K = typeof inner.Deep;', 'reference src/ns.ts#inner.Deep'],
    ['export type K = typeof ns.inner.Deep;', 'reference src/ns.ts#inner.Deep'],
    ['export const K = make<string>;', 'reference src/ns.ts#make'],
    ['export const K = ns.make<string>;', 'reference src/ns.ts#make'],
    ['export const K = ns.Base;', 'reference src/ns.ts#Base'],
  ])('links `%s` to the value it names, dotted or not', async (declaration, edge) => {
    expect(await edgesFromK(declaration)).toEqual([edge]);
  });

  it('keeps a class passed to a call in `extends` as a value', async () => {
    expect(await edgesFromK('export class K extends mixin(ns.Base) {}')).toEqual([
      'reference src/ns.ts#Base',
      'call src/ns.ts#mixin',
    ]);
  });
});
