import { describe, expect, it } from 'vitest';
import { CALLER_CAP, TOTAL_CAP } from '../src/pipeline/context-expansion.js';
import { buildChangeGraph, mapHunksToSymbols, type ChangeGraph } from '../src/pipeline/index.js';
import {
  ChangeKind,
  Side,
  type ContextSymbol,
  type Edge,
  type FrontierEntry,
  type SymbolId,
} from '../src/types/index.js';
import { compareCodePoints } from '../src/util/index.js';
import { inMemoryChange, type InMemoryChange } from './helpers/in-memory-change.js';
import { graphFixture } from './helpers/map-fixture.js';

const FIXTURE_TIMEOUT = 60_000;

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
  const affected = context.affectedBySignatureChange ? ' affected' : '';

  return `${context.symbol.filePath}#${context.symbol.qualifiedName} ${distances.join(' ')} line ${String(context.line)}${affected}`;
}

function describeFrontier(entry: FrontierEntry): string {
  const hidden = entry.hiddenCallers === undefined ? '' : ` hidden ${String(entry.hiddenCallers)}`;

  return `${entry.symbol.filePath}#${entry.symbol.qualifiedName} ${entry.reasons.join(',')} line ${String(entry.line)}${hidden}`;
}

interface DescribedGraph {
  edges: string[];
  contextEdges: string[];
  symbols: string[];
  frontier: string[];
}

function describeGraph(graph: ChangeGraph): DescribedGraph {
  return {
    edges: graph.edges.map(describeEdge),
    contextEdges: graph.context.edges.map(describeEdge),
    symbols: graph.context.symbols.map(describeSymbol),
    frontier: graph.context.frontier.map(describeFrontier),
  };
}

async function graphOf(change: InMemoryChange): Promise<ChangeGraph> {
  const { projects, files } = inMemoryChange(change);
  const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });

  return buildChangeGraph({ projects, files, changes, linkedResources });
}

describe('buildChangeGraph: callers', () => {
  it(
    'finds the callers of a changed helper, with their lines',
    async () => {
      const { graph } = await graphFixture('simple-call-chain');

      expect(describeGraph(graph)).toEqual({
        edges: ['src/b.ts#b call src/c.ts#c'],
        contextEdges: ['src/a.ts#a call src/b.ts#b'],
        symbols: ['src/a.ts#a in 2 line 3', 'src/b.ts#b in 1 line 3'],
        frontier: ['src/a.ts#a depth-limit line 3'],
      });
    },
    FIXTURE_TIMEOUT,
  );

  it('never makes a call through an interface a resolved incoming edge', async () => {
    const logger = 'export interface Logger {\n  log(message: string): void;\n}\n';
    const consoleLogger = (suffix: string): string =>
      [
        "import type { Logger } from './logger';",
        '',
        'export class ConsoleLogger implements Logger {',
        '  log(message: string): void {',
        `    console.log(message${suffix});`,
        '  }',
        '}',
        '',
      ].join('\n');
    const service = [
      "import type { Logger } from './logger';",
      '',
      'export class OrderService {',
      '  constructor(private readonly logger: Logger) {}',
      '',
      '  placeOrder(orderId: string): void {',
      '    this.logger.log(orderId);',
      '  }',
      '}',
      '',
    ].join('\n');
    const unchanged = { 'src/logger.ts': logger, 'src/order-service.ts': service };

    expect(
      describeGraph(
        await graphOf({
          base: { ...unchanged, 'src/console-logger.ts': consoleLogger('') },
          head: { ...unchanged, 'src/console-logger.ts': consoleLogger(" + '!'") },
        }),
      ),
    ).toEqual({ edges: [], contextEdges: [], symbols: [], frontier: [] });
  });

  it('finds callers that import the symbol by name, under another name, by default and by namespace', async () => {
    const total = (step: number): string =>
      [
        'export function total(values: number[]): number {',
        `  return values.length + ${String(step)};`,
        '}',
        '',
        'export default function (values: number[]): number {',
        `  return values.length * ${String(step)};`,
        '}',
        '',
      ].join('\n');
    const callers = {
      'src/named.ts':
        "import { total } from './total';\n\nexport function named(): number {\n  return total([]);\n}\n",
      'src/renamed.ts':
        "import { total as sum } from './total';\n\nexport function renamed(): number {\n  return sum([]);\n}\n",
      'src/defaulted.ts':
        "import product from './total';\n\nexport function defaulted(): number {\n  return product([]);\n}\n",
      'src/spaced.ts':
        "import * as totals from './total';\n\nexport function spaced(): number {\n  return totals.total([]);\n}\n",
    };

    expect(
      describeGraph(
        await graphOf({
          base: { ...callers, 'src/total.ts': total(1) },
          head: { ...callers, 'src/total.ts': total(2) },
        }),
      ),
    ).toEqual({
      edges: [
        'src/defaulted.ts#defaulted call src/total.ts#default',
        'src/named.ts#named call src/total.ts#total',
        'src/renamed.ts#renamed call src/total.ts#total',
        'src/spaced.ts#spaced call src/total.ts#total',
      ],
      contextEdges: [],
      symbols: [
        'src/defaulted.ts#defaulted in 1 line 3',
        'src/named.ts#named in 1 line 3',
        'src/renamed.ts#renamed in 1 line 3',
        'src/spaced.ts#spaced in 1 line 3',
      ],
      frontier: [],
    });
  });

  it('finds a caller through a union receiver for the member that changed', async () => {
    const shapes = (size: number): string =>
      [
        'export class Circle {',
        '  draw(): number {',
        '    return 1;',
        '  }',
        '}',
        '',
        'export class Square {',
        '  draw(): number {',
        `    return ${String(size)};`,
        '  }',
        '}',
        '',
      ].join('\n');
    const render = [
      "import type { Circle, Square } from './shapes';",
      '',
      'export function render(shape: Circle | Square): number {',
      '  return shape.draw();',
      '}',
      '',
    ].join('\n');

    expect(
      describeGraph(
        await graphOf({
          base: { 'src/shapes.ts': shapes(2), 'src/render.ts': render },
          head: { 'src/shapes.ts': shapes(3), 'src/render.ts': render },
        }),
      ),
    ).toEqual({
      edges: ['src/render.ts#render call src/shapes.ts#Square.draw'],
      contextEdges: [],
      symbols: ['src/render.ts#render in 1 line 3'],
      frontier: [],
    });
  });

  it('finds callers of a changed constructor through `new` and `super(...)`', async () => {
    const base = (step: number): string =>
      [
        'export class Gauge {',
        '  constructor(readonly level: number) {',
        `    this.level = level + ${String(step)};`,
        '  }',
        '}',
        '',
      ].join('\n');
    const users = [
      "import { Gauge } from './gauge';",
      '',
      'export function make(): Gauge {',
      '  return new Gauge(1);',
      '}',
      '',
      'export class Fuel extends Gauge {',
      '  constructor() {',
      '    super(2);',
      '  }',
      '}',
      '',
    ].join('\n');

    const described = describeGraph(
      await graphOf({
        base: { 'src/gauge.ts': base(1), 'src/users.ts': users },
        head: { 'src/gauge.ts': base(2), 'src/users.ts': users },
      }),
    );

    expect(described.edges).toEqual([
      'src/users.ts#Fuel.constructor call src/gauge.ts#Gauge.constructor',
      'src/users.ts#make call src/gauge.ts#Gauge.constructor',
    ]);
  });

  it(
    'finds a removed symbol’s caller in base and lists it once, under its head path and line',
    async () => {
      const { graph } = await graphFixture('moved-caller');

      expect(describeGraph(graph)).toEqual({
        edges: [
          'src/caller.ts#run call src/legacy.ts#legacy',
          'src/caller.ts#run call src/modern.ts#legacy',
        ],
        contextEdges: [],
        symbols: ['src/caller.ts#run in 1 line 5'],
        frontier: [],
      });
    },
    FIXTURE_TIMEOUT,
  );
});

function pad(index: number): string {
  return String(index).padStart(3, '0');
}

function functions(names: readonly string[], body: (name: string) => string): string {
  return names
    .map((name) => `export function ${name}(): number {\n  return ${body(name)};\n}\n`)
    .join('\n');
}

function named(prefix: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => `${prefix}${pad(index)}`);
}

function targetFile(value: number): string {
  return `export function target(): number {\n  return ${String(value)};\n}\n`;
}

function callersFile(names: readonly string[]): string {
  return `import { target } from './target';\n\n${functions(names, () => 'target()')}`;
}

describe('buildChangeGraph: expanding through unchanged code', () => {
  it(
    'keeps a changed → unchanged → changed chain as edges through the unchanged symbol',
    async () => {
      const { graph } = await graphFixture('chain-through-unchanged');

      expect(describeGraph(graph)).toEqual({
        edges: ['src/a.ts#a call src/b.ts#b', 'src/b.ts#b call src/c.ts#c'],
        contextEdges: [],
        symbols: ['src/b.ts#b out 1 in 1 line 3'],
        frontier: [],
      });
    },
    FIXTURE_TIMEOUT,
  );

  it('expands a symbol reached by type-usage and by call at the same level, in either key order', async () => {
    const box = ['export class Base {}', '', 'export class Box extends Base {}', ''].join('\n');
    const users = (typer: string, caller: string, value: string): string =>
      [
        "import { Box } from './box';",
        '',
        `export function ${typer}(box: Box): string {`,
        `  return String(box) + '${value}';`,
        '}',
        '',
        `export function ${caller}(): Box {`,
        `  return new Box() ?? '${value}';`,
        '}',
        '',
      ].join('\n');
    const orders = [
      ['aTyped', 'zCalled'],
      ['zTyped', 'aCalled'],
    ] as const;

    for (const [typer, caller] of orders) {
      const described = describeGraph(
        await graphOf({
          base: { 'src/box.ts': box, 'src/users.ts': users(typer, caller, '1') },
          head: { 'src/box.ts': box, 'src/users.ts': users(typer, caller, '2') },
        }),
      );

      expect(described.symbols).toEqual([
        'src/box.ts#Base out 2 line 1',
        'src/box.ts#Box out 1 line 3',
      ]);
      expect(described.contextEdges).toEqual(['src/box.ts#Box type-usage src/box.ts#Base']);
    }
  });
});

describe('buildChangeGraph: depth limit', () => {
  it('stops three hops out and two hops in, marking where it stopped', async () => {
    const chain = [
      'export function out1(): number {\n  return out2();\n}\n',
      'export function out2(): number {\n  return out3();\n}\n',
      'export function out3(): number {\n  return out4();\n}\n',
      'export function out4(): number {\n  return 4;\n}\n',
      'export function in1(): number {\n  return middle(0);\n}\n',
      'export function in2(): number {\n  return in1();\n}\n',
      'export function in3(): number {\n  return in2();\n}\n',
    ].join('\n');
    const middle = (value: number): string =>
      `export function middle(input: number): number {\n  return out1() + input + ${String(value)};\n}\n`;
    const described = describeGraph(
      await graphOf({
        base: { 'src/chain.ts': `${chain}\n${middle(1)}` },
        head: { 'src/chain.ts': `${chain}\n${middle(2)}` },
      }),
    );

    expect(described.symbols).toEqual([
      'src/chain.ts#in1 in 1 line 17',
      'src/chain.ts#in2 in 2 line 21',
      'src/chain.ts#out1 out 1 line 1',
      'src/chain.ts#out2 out 2 line 5',
      'src/chain.ts#out3 out 3 line 9',
    ]);
    expect(described.frontier).toEqual([
      'src/chain.ts#in2 depth-limit line 21',
      'src/chain.ts#out3 depth-limit line 9',
    ]);
    expect(described.contextEdges).toEqual([
      'src/chain.ts#in2 call src/chain.ts#in1',
      'src/chain.ts#out1 call src/chain.ts#out2',
      'src/chain.ts#out2 call src/chain.ts#out3',
    ]);
  });
});

describe('buildChangeGraph: what a type-usage reaches', () => {
  it('loads a symbol used only as a type, but does not expand it in either direction', async () => {
    const box = 'export class Base {}\n\nexport class Box extends Base {}\n';
    const shape = (field: string): string => `export interface Shape {\n  ${field}: number;\n}\n`;
    const users = [
      "import type { Box } from './box';",
      "import type { Shape } from './shape';",
      '',
      'export function area(shape: Shape): number {',
      '  return 1;',
      '}',
      '',
      'export function report(): number {',
      '  return area({ width: 1 } as never);',
      '}',
      '',
    ].join('\n');
    const typed = (value: string): string =>
      `import type { Box } from './box';\n\nexport function typed(box: Box): string {\n  return String(box) + '${value}';\n}\n`;
    const unchanged = { 'src/box.ts': box, 'src/users.ts': users };

    expect(
      describeGraph(
        await graphOf({
          base: { ...unchanged, 'src/shape.ts': shape('width'), 'src/typed.ts': typed('1') },
          head: { ...unchanged, 'src/shape.ts': shape('size'), 'src/typed.ts': typed('2') },
        }),
      ),
    ).toEqual({
      edges: [
        'src/typed.ts#typed type-usage src/box.ts#Box',
        'src/users.ts#area type-usage src/shape.ts#Shape',
      ],
      contextEdges: [],
      symbols: ['src/box.ts#Box out 1 line 3', 'src/users.ts#area in 1 line 4 affected'],
      frontier: [],
    });
  });
});

describe('buildChangeGraph: caller cap', () => {
  it('shows the first callers by key and counts the rest on a frontier entry, the same on every run', async () => {
    const callers = callersFile(named('caller', CALLER_CAP + 3));
    const change = {
      base: { 'src/target.ts': targetFile(1), 'src/callers.ts': callers },
      head: { 'src/target.ts': targetFile(2), 'src/callers.ts': callers },
    };
    const first = await graphOf(change);
    const second = await graphOf(change);
    const described = describeGraph(first);

    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(described.edges).toEqual(
      named('caller', CALLER_CAP).map((name) => `src/callers.ts#${name} call src/target.ts#target`),
    );
    expect(described.symbols).toEqual(
      named('caller', CALLER_CAP).map(
        (name, index) => `src/callers.ts#${name} in 1 line ${String(3 + index * 4)}`,
      ),
    );
    expect(described.frontier).toEqual(['src/target.ts#target caller-cap line 1 hidden 3']);
  });

  it('shows the edge of a caller past the cap that is loaded another way, and does not count it', async () => {
    const names = named('caller', CALLER_CAP + 2);
    const last = names[names.length - 1] ?? '';
    const start = (value: number): string =>
      `import { ${last} } from './callers';\n\nexport function start(): number {\n  return ${last}() + ${String(value)};\n}\n`;
    const callers = callersFile(names);
    const described = describeGraph(
      await graphOf({
        base: {
          'src/target.ts': targetFile(1),
          'src/callers.ts': callers,
          'src/start.ts': start(1),
        },
        head: {
          'src/target.ts': targetFile(2),
          'src/callers.ts': callers,
          'src/start.ts': start(2),
        },
      }),
    );

    expect(described.edges).toContain(`src/callers.ts#${last} call src/target.ts#target`);
    expect(described.edges).not.toContain(
      `src/callers.ts#${names[CALLER_CAP] ?? ''} call src/target.ts#target`,
    );
    expect(described.frontier).toEqual(['src/target.ts#target caller-cap line 1 hidden 1']);
  });

  it('gives a removed and an added change sharing a key one search unit and one frontier entry', async () => {
    const callers = callersFile(named('caller', CALLER_CAP + 1));
    const { projects } = inMemoryChange({
      base: { 'src/target.ts': targetFile(1), 'src/callers.ts': callers },
      head: { 'src/target.ts': targetFile(2), 'src/callers.ts': callers },
    });
    const deleted = inMemoryChange({ base: { 'src/target.ts': targetFile(1) }, head: {} }).files;
    const added = inMemoryChange({ base: {}, head: { 'src/target.ts': targetFile(2) } }).files;
    const files = [...deleted, ...added];
    const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });

    expect(changes.map((change) => change.change)).toEqual([ChangeKind.removed, ChangeKind.added]);
    expect(
      describeGraph(await buildChangeGraph({ projects, files, changes, linkedResources })).frontier,
    ).toEqual(['src/target.ts#target caller-cap line 1 hidden 1']);
  });
});

function describeDirectCallers(graph: ChangeGraph): string[] {
  const name = (symbol: SymbolId): string => `${symbol.filePath}#${symbol.qualifiedName}`;

  return graph.directCallers.map(({ symbol, callers }) =>
    `${name(symbol)} <- ${callers.map(name).join(', ')}`.trim(),
  );
}

describe('buildChangeGraph: every direct caller', () => {
  it('lists the callers past the cap too, by key', async () => {
    const names = named('caller', CALLER_CAP + 3);
    const callers = callersFile([...names].reverse());
    const graph = await graphOf({
      base: { 'src/target.ts': targetFile(1), 'src/callers.ts': callers },
      head: { 'src/target.ts': targetFile(2), 'src/callers.ts': callers },
    });

    expect(describeDirectCallers(graph)).toEqual([
      `src/target.ts#target <- ${names.map((name) => `src/callers.ts#${name}`).join(', ')}`,
    ]);
    expect(describeGraph(graph).frontier).toEqual([
      'src/target.ts#target caller-cap line 1 hidden 3',
    ]);
  });

  it('lists changed callers and type-only users, once each, and never the symbol itself', async () => {
    const files = (value: number): Readonly<Record<string, string>> => ({
      'src/tree.ts': [
        `export interface Leaf {\n  size: ${String(value)};\n}\n`,
        `export function count(depth: number): number {\n  return depth > ${String(value)} ? count(depth - 1) : 0;\n}\n`,
        `export function total(leaf: Leaf): number {\n  return leaf.size + count(${String(value)}) + count(3);\n}\n`,
      ].join('\n'),
      'src/use.ts':
        "import { count, type Leaf } from './tree';\n\nexport function use(leaf: Leaf, other: Leaf): number {\n  return count(leaf.size + other.size);\n}\n",
    });

    expect(describeDirectCallers(await graphOf({ base: files(1), head: files(2) }))).toEqual([
      'src/tree.ts#Leaf <- src/tree.ts#total, src/use.ts#use',
      'src/tree.ts#count <- src/tree.ts#total, src/use.ts#use',
      'src/tree.ts#total <-',
    ]);
  });

  it('leaves out the callers of a caller, and what the symbol itself calls', async () => {
    const files = (value: number): Readonly<Record<string, string>> => ({
      'src/target.ts': `import { helper } from './helper';\n\nexport function target(value: ${value === 1 ? 'number' : 'string'}): void {\n  helper(value);\n}\n`,
      'src/helper.ts': 'export function helper(value: unknown): void {}\n',
      'src/near.ts':
        "import { target } from './target';\n\nexport function near(): void {\n  target(undefined as never);\n}\n",
      'src/far.ts':
        "import { near } from './near';\n\nexport function far(): void {\n  near();\n}\n",
    });
    const graph = await graphOf({ base: files(1), head: files(2) });

    expect(describeGraph(graph).symbols).toEqual([
      'src/far.ts#far in 2 line 3 affected',
      'src/helper.ts#helper out 1 line 1',
      'src/near.ts#near in 1 line 3 affected',
    ]);
    expect(describeDirectCallers(graph)).toEqual(['src/target.ts#target <- src/near.ts#near']);
  });

  it('gives a removed and an added change sharing a key one entry', async () => {
    const callers = callersFile(['caller']);
    const { projects } = inMemoryChange({
      base: { 'src/target.ts': targetFile(1), 'src/callers.ts': callers },
      head: { 'src/target.ts': targetFile(2), 'src/callers.ts': callers },
    });
    const deleted = inMemoryChange({ base: { 'src/target.ts': targetFile(1) }, head: {} }).files;
    const added = inMemoryChange({ base: {}, head: { 'src/target.ts': targetFile(2) } }).files;
    const files = [...deleted, ...added];
    const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });

    expect(
      describeDirectCallers(await buildChangeGraph({ projects, files, changes, linkedResources })),
    ).toEqual(['src/target.ts#target <- src/callers.ts#caller']);
  });
});

describe('buildChangeGraph: total cap', () => {
  it('admits all of the first hop past the cap, then cuts the second and skips searching', async () => {
    const callees = named('callee', TOTAL_CAP + 1);
    const root = (value: number): string =>
      [
        `import { ${callees.join(', ')} } from './callees';`,
        '',
        `export function root(): number {\n  return ${callees.map((name) => `${name}()`).join(' + ')} + ${String(value)};\n}`,
        '',
      ].join('\n');
    const unchanged = {
      'src/callees.ts': `import { deeper } from './deeper';\n\n${functions(callees, () => 'deeper()')}`,
      'src/deeper.ts': 'export function deeper(): number {\n  return 1;\n}\n',
      'src/user.ts':
        "import { root } from './root';\n\nexport function user(): number {\n  return root();\n}\n",
      'src/boot.ts': "import { root } from './root';\n\nroot();\n",
    };
    const described = describeGraph(
      await graphOf({
        base: { ...unchanged, 'src/root.ts': root(1) },
        head: { ...unchanged, 'src/root.ts': root(2) },
      }),
    );

    expect(described.symbols).toHaveLength(TOTAL_CAP + 3);
    expect(described.symbols).toContain('src/boot.ts#<module> in 1 line 1');
    expect(described.symbols).not.toContain('src/deeper.ts#deeper out 2 line 1');
    expect(described.frontier).toEqual([
      ...callees.map(
        (name, index) => `src/callees.ts#${name} total-cap line ${String(3 + index * 4)}`,
      ),
      'src/user.ts#user total-cap line 3',
    ]);
  });

  it('cuts the second hop in key order once the cap is reached', async () => {
    const callees = named('callee', TOTAL_CAP - 2);
    const deeper = named('deeper', TOTAL_CAP - 2);
    const root = (value: number): string =>
      [
        `import { ${callees.join(', ')} } from './callees';`,
        '',
        `export function root(): number {\n  return ${callees.map((name) => `${name}()`).join(' + ')} + ${String(value)};\n}`,
        '',
      ].join('\n');
    const unchanged = {
      'src/callees.ts': `import { ${deeper.join(', ')} } from './deeper';\n\n${functions(callees, (name) => `deeper${name.slice('callee'.length)}()`)}`,
      'src/deeper.ts': functions(deeper, () => '1'),
    };
    const described = describeGraph(
      await graphOf({
        base: { ...unchanged, 'src/root.ts': root(1) },
        head: { ...unchanged, 'src/root.ts': root(2) },
      }),
    );

    expect(described.symbols.filter((symbol) => symbol.startsWith('src/deeper.ts'))).toEqual([
      'src/deeper.ts#deeper000 out 2 line 1',
      'src/deeper.ts#deeper001 out 2 line 5',
    ]);
    expect(described.frontier).toEqual(
      callees
        .slice(2)
        .map(
          (name, index) => `src/callees.ts#${name} total-cap line ${String(3 + (index + 2) * 4)}`,
        ),
    );
  });
});

describe('buildChangeGraph: abort during expansion', () => {
  it('rejects promptly when aborted after the first reference search starts', async () => {
    const callers = callersFile(named('caller', 2));
    const { projects, files } = inMemoryChange({
      base: { 'src/target.ts': targetFile(1), 'src/callers.ts': callers },
      head: { 'src/target.ts': targetFile(2), 'src/callers.ts': callers },
    });
    const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });
    const controller = new AbortController();
    const { project } = projects.head;
    const original = project.getLanguageService.bind(project);

    project.getLanguageService = () => {
      controller.abort(new Error('stopped'));

      return original();
    };

    await expect(
      buildChangeGraph({ projects, files, changes, linkedResources, signal: controller.signal }),
    ).rejects.toThrow('stopped');
  });
});

describe('buildChangeGraph: affected by a signature change', () => {
  it(
    'flags the unchanged callers within two incoming hops of a signature change, and nothing reached another way',
    async () => {
      const { graph, result } = await graphFixture('signature-change');

      expect(
        result.changes.map((change) => `${change.symbol.qualifiedName} ${change.change}`),
      ).toEqual([
        'log modified',
        'Money signature-changed',
        'price signature-changed',
        'quote modified',
        'start modified',
      ]);
      expect(describeGraph(graph).symbols).toEqual([
        'src/audit.ts#audit in 1 line 4 affected',
        'src/checkout.ts#checkout out 1 in 1 line 4 affected',
        'src/describe.ts#describe out 2 in 1 line 3 affected',
        'src/format.ts#format out 2 line 1',
        'src/print-all.ts#printAll out 1 line 3',
        'src/round.ts#round out 1 line 1',
        'src/submit.ts#submit in 2 line 3 affected',
        'src/via-quote.ts#viaQuote in 1 line 3',
      ]);
    },
    FIXTURE_TIMEOUT,
  );
});

describe('buildChangeGraph: which members are searched', () => {
  it('finds the callers and readers of every property and getter, whatever its initialiser', async () => {
    const service = (value: number): string =>
      [
        'function wrap<T>(callback: T): T {',
        '  return callback;',
        '}',
        '',
        'export class Service {',
        `  handle = (): number => ${String(value)};`,
        `  onSave = wrap((): number => ${String(value)});`,
        `  limit = ${String(value)};`,
        '',
        '  get size(): number {',
        `    return ${String(value)};`,
        '  }',
        '',
        '  get runner(): () => number {',
        `    return () => ${String(value)};`,
        '  }',
        '}',
        '',
      ].join('\n');
    const user = [
      "import type { Service } from './service';",
      '',
      'export function use(service: Service): number {',
      '  return service.handle() + service.onSave() + service.runner() + service.limit + service.size;',
      '}',
      '',
    ].join('\n');

    expect(
      describeGraph(
        await graphOf({
          base: { 'src/service.ts': service(1), 'src/use.ts': user },
          head: { 'src/service.ts': service(2), 'src/use.ts': user },
        }),
      ),
    ).toEqual({
      edges: [
        'src/service.ts#Service.onSave call src/service.ts#wrap',
        'src/use.ts#use call src/service.ts#Service.handle',
        'src/use.ts#use reference src/service.ts#Service.limit',
        'src/use.ts#use call src/service.ts#Service.onSave',
        'src/use.ts#use call src/service.ts#Service.runner',
        'src/use.ts#use reference src/service.ts#Service.size',
      ],
      contextEdges: [],
      symbols: ['src/service.ts#wrap out 1 line 1', 'src/use.ts#use in 1 line 3'],
      frontier: [],
    });
  });
});

describe('buildChangeGraph: finding readers', () => {
  const service = (value: number): string =>
    [
      'export class Service {',
      `  limit = ${String(value)};`,
      `  'max-size' = ${String(value)};`,
      `  #secret = ${String(value)};`,
      '',
      '  set level(next: number) {',
      `    void (next + ${String(value)});`,
      '  }',
      '',
      '  open(): number {',
      '    return this.#secret;',
      '  }',
      '}',
      '',
    ].join('\n');

  async function edgesInto(
    body: string,
    target: string,
    parameters = 'service: Service',
  ): Promise<string[]> {
    const use = `import type { Service } from './service';\n\nexport function use(${parameters}): void {\n  ${body}\n}\n`;
    const graph = await graphOf({
      base: { 'src/service.ts': service(1), 'src/use.ts': use },
      head: { 'src/service.ts': service(2), 'src/use.ts': use },
    });

    return describeGraph(graph).edges.filter((edge) => edge.endsWith(`#${target}`));
  }

  it.each([
    ['access', 'void service.limit;', 'Service.limit'],
    ['optional chaining', 'void service?.limit;', 'Service.limit'],
    ['a literal key', "void service['limit'];", 'Service.limit'],
    ['a quoted name', "void service['max-size'];", "Service.'max-size'"],
    ['shorthand destructuring', 'const { limit } = service;', 'Service.limit'],
    ['renamed destructuring', 'const { limit: most } = service;', 'Service.limit'],
    ['for…of', 'for (const { limit } of [service]) void limit;', 'Service.limit'],
    ['a callback parameter', '[service].map(({ limit }) => limit);', 'Service.limit'],
    ['an assignment', 'service.limit = 3;', 'Service.limit'],
    ['a write to a setter with no getter', 'service.level = 3;', 'Service.level'],
  ])('finds a use by %s from the member’s side', async (_form, body, target) => {
    expect(await edgesInto(body, target)).toEqual([
      `src/use.ts#use reference src/service.ts#${target}`,
    ]);
  });

  it('finds a use in a nested pattern and through a mapped type', async () => {
    const parameters = 'outer: { service: Service }, partial: Partial<Service>';

    expect(
      await edgesInto('const { service: { limit } } = outer;', 'Service.limit', parameters),
    ).toHaveLength(1);
    expect(await edgesInto('void partial.limit;', 'Service.limit', parameters)).toHaveLength(1);
  });

  it.each([
    ['access', 'void shape.limit;', 'Service | Other'],
    ['shorthand destructuring', 'const { limit } = shape;', 'Service | Other'],
    ['access on a mapped type in it', 'void shape.limit;', 'Readonly<Service> | Other'],
  ])('finds a use on a union receiver by %s from the member’s side', async (_form, body, type) => {
    const use = `import type { Service } from './service';\n\nexport class Other {\n  limit = 0;\n}\n\nexport function use(shape: ${type}): void {\n  ${body}\n}\n`;
    const graph = await graphOf({
      base: { 'src/service.ts': service(1), 'src/use.ts': use },
      head: { 'src/service.ts': service(2), 'src/use.ts': use },
    });

    expect(describeGraph(graph).edges).toContain(
      'src/use.ts#use reference src/service.ts#Service.limit',
    );
  });

  it('finds the reader of a class property that a merged interface declares first', async () => {
    const merged = (value: number): string =>
      `export interface Merged {\n  limit: number;\n}\n\nexport class Merged {\n  limit = ${String(value)};\n}\n`;
    const use =
      "import type { Merged } from './merged';\n\nexport function use(merged: Merged): number {\n  return merged.limit;\n}\n";

    expect(
      describeGraph(
        await graphOf({
          base: { 'src/merged.ts': merged(1), 'src/use.ts': use },
          head: { 'src/merged.ts': merged(2), 'src/use.ts': use },
        }),
      ).edges,
    ).toEqual(['src/use.ts#use reference src/merged.ts#Merged.limit']);
  });

  it('finds the reader of a private name', async () => {
    expect(await edgesInto('', 'Service.#secret')).toEqual([
      'src/service.ts#Service.open reference src/service.ts#Service.#secret',
    ]);
  });

  it('finds a destructured use of a re-exported function from the function’s side', async () => {
    const helper = (value: number): string =>
      `export function helper(): number {\n  return ${String(value)};\n}\n`;
    const unchanged = {
      'src/barrel.ts': "export { helper } from './helper';\n",
      'src/use.ts':
        "export async function use(): Promise<unknown> {\n  const { helper } = await import('./barrel');\n\n  return helper;\n}\n",
    };

    expect(
      describeGraph(
        await graphOf({
          base: { ...unchanged, 'src/helper.ts': helper(1) },
          head: { ...unchanged, 'src/helper.ts': helper(2) },
        }),
      ).edges,
    ).toEqual(['src/use.ts#use reference src/helper.ts#helper']);
  });

  it('does not list a reader of the base class’s property for an override', async () => {
    const classes = (value: number): string =>
      `export class Base {\n  limit = 1;\n}\n\nexport class Derived extends Base {\n  override limit = ${String(value)};\n}\n`;
    const use =
      "import type { Base } from './classes';\n\nexport function use(base: Base): number {\n  return base.limit;\n}\n";

    expect(
      describeGraph(
        await graphOf({
          base: { 'src/classes.ts': classes(2), 'src/use.ts': use },
          head: { 'src/classes.ts': classes(3), 'src/use.ts': use },
        }),
      ),
    ).toEqual({ edges: [], contextEdges: [], symbols: [], frontier: [] });
  });

  it('finds a removed property’s reader in base', async () => {
    const use =
      "import type { Box } from './box';\n\nexport function use(box: Box): number {\n  return box.gone;\n}\n";

    expect(
      describeGraph(
        await graphOf({
          base: { 'src/box.ts': 'export class Box {\n  gone = 1;\n}\n', 'src/use.ts': use },
          head: { 'src/box.ts': 'export class Box {}\n', 'src/use.ts': use },
        }),
      ).edges,
    ).toContain('src/use.ts#use reference src/box.ts#Box.gone');
  });

  it('flags the reader of a property whose signature changed, and the reader’s caller', async () => {
    const box = (type: string): string => `export class Box {\n  limit?: ${type};\n}\n`;
    const use = [
      "import type { Box } from './box';",
      '',
      'export function read(box: Box): unknown {',
      '  return box.limit;',
      '}',
      '',
      'export function outer(box: Box): unknown {',
      '  return read(box);',
      '}',
      '',
    ].join('\n');

    expect(
      describeGraph(
        await graphOf({
          base: { 'src/box.ts': box('number'), 'src/use.ts': use },
          head: { 'src/box.ts': box('string'), 'src/use.ts': use },
        }),
      ).symbols,
    ).toEqual(['src/use.ts#outer in 2 line 7 affected', 'src/use.ts#read in 1 line 3 affected']);
  });

  it('flags the readers of a changed enum', async () => {
    const color = (last: string): string => `export enum Color {\n  Red,\n  ${last},\n}\n`;
    const use =
      "import { Color } from './color';\n\nexport function pick(): number {\n  return Color.Red;\n}\n";

    expect(
      describeGraph(
        await graphOf({
          base: { 'src/color.ts': color('Blue'), 'src/use.ts': use },
          head: { 'src/color.ts': color('Green'), 'src/use.ts': use },
        }),
      ),
    ).toEqual({
      edges: ['src/use.ts#pick reference src/color.ts#Color'],
      contextEdges: [],
      symbols: ['src/use.ts#pick in 1 line 3 affected'],
      frontier: [],
    });
  });

  it('flags the constructor that assigns a property whose signature changed, and its `new` sites', async () => {
    const box = (type: string): string =>
      `export class Box {\n  limit: ${type};\n\n  constructor() {\n    this.limit = 1;\n  }\n}\n`;
    const use =
      "import { Box } from './box';\n\nexport function make(): unknown {\n  return new Box();\n}\n";

    expect(
      describeGraph(
        await graphOf({
          base: { 'src/box.ts': box('number'), 'src/use.ts': use },
          head: { 'src/box.ts': box('number | string'), 'src/use.ts': use },
        }),
      ).symbols,
    ).toEqual([
      'src/box.ts#Box.constructor in 1 line 4 affected',
      'src/use.ts#make in 2 line 3 affected',
    ]);
  });

  it('caps the readers of a property and counts the rest, the same on every run', async () => {
    const box = (value: number): string => `export class Box {\n  limit = ${String(value)};\n}\n`;
    const readers = `import type { Box } from './box';\n\n${named('reader', CALLER_CAP + 3)
      .map((name) => `export function ${name}(box: Box): number {\n  return box.limit;\n}\n`)
      .join('\n')}`;
    const change = {
      base: { 'src/box.ts': box(1), 'src/readers.ts': readers },
      head: { 'src/box.ts': box(2), 'src/readers.ts': readers },
    };
    const first = await graphOf(change);
    const second = await graphOf(change);
    const described = describeGraph(first);

    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(described.edges).toEqual(
      named('reader', CALLER_CAP).map(
        (name) => `src/readers.ts#${name} reference src/box.ts#Box.limit`,
      ),
    );
    expect(described.frontier).toEqual(['src/box.ts#Box.limit caller-cap line 2 hidden 3']);
  });

  it('ends on a property and a method that use each other', async () => {
    const loop = (value: number): string =>
      `export class Loop {\n  limit = this.read() + ${String(value)};\n\n  read(): number {\n    return this.limit * ${String(value)};\n  }\n}\n`;

    expect(
      describeGraph(
        await graphOf({ base: { 'src/loop.ts': loop(1) }, head: { 'src/loop.ts': loop(2) } }),
      ).edges,
    ).toEqual([
      'src/loop.ts#Loop.limit call src/loop.ts#Loop.read',
      'src/loop.ts#Loop.read reference src/loop.ts#Loop.limit',
    ]);
  });
});

describe('buildChangeGraph: language services', () => {
  it('builds a language service only on the sides it searches', async () => {
    const callers = callersFile(named('caller', 1));
    const { projects, files } = inMemoryChange({
      base: { 'src/target.ts': targetFile(1), 'src/callers.ts': callers },
      head: { 'src/target.ts': targetFile(2), 'src/callers.ts': callers },
    });
    const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });
    const created: string[] = [];

    for (const side of [Side.base, Side.head]) {
      const { project } = projects[side];
      const original = project.getLanguageService.bind(project);

      project.getLanguageService = () => {
        created.push(side);

        return original();
      };
    }

    await buildChangeGraph({ projects, files, changes, linkedResources });

    expect([...new Set(created)]).toEqual([Side.head]);
  });

  it('builds no language service when no changed symbol needs a caller search', async () => {
    const { projects, files } = inMemoryChange({
      base: { 'src/boot.ts': 'void 1;\n' },
      head: { 'src/boot.ts': 'void 2;\n' },
    });
    const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });
    const created: string[] = [];

    for (const side of [Side.base, Side.head]) {
      const { project } = projects[side];
      const original = project.getLanguageService.bind(project);

      project.getLanguageService = () => {
        created.push(side);

        return original();
      };
    }

    await buildChangeGraph({ projects, files, changes, linkedResources });

    expect(changes.map((change) => change.symbol.qualifiedName)).toEqual(['<module>']);
    expect(created).toEqual([]);
  });
});

describe('buildChangeGraph: two runs', () => {
  it.each(['moved-caller', 'signature-change'])(
    'gives byte-identical output on two runs of %s',
    async (fixture) => {
      const first = await graphFixture(fixture);
      const second = await graphFixture(fixture);

      expect(JSON.stringify(second.graph)).toBe(JSON.stringify(first.graph));
    },
    FIXTURE_TIMEOUT,
  );
});

function graphPaths(graph: ChangeGraph): string[] {
  const symbols = [
    ...graph.edges.flatMap((edge) => (edge.resolved ? [edge.from, edge.to] : [edge.from])),
    ...graph.context.edges.flatMap((edge) => (edge.resolved ? [edge.from, edge.to] : [edge.from])),
    ...graph.context.symbols.map((context) => context.symbol),
    ...graph.context.frontier.map((entry) => entry.symbol),
  ];

  return [...new Set(symbols.map((symbol) => symbol.filePath))].sort(compareCodePoints);
}

describe('buildChangeGraph: test files are outside the graph', () => {
  it('throws when given a change in a test file', async () => {
    await expect(
      graphOf({
        base: { 'src/a.test.ts': 'export const a = 1;\n' },
        head: { 'src/a.test.ts': 'export const a = 2;\n' },
      }),
    ).rejects.toThrow(/^buildChangeGraph: src\/a\.test\.ts#a is in a test file/);
  });

  it('treats a file renamed into a test name as a test on both sides, and one renamed out of it as code', async () => {
    const target = (body: string): string =>
      `export function target(): number {\n  return ${body};\n}\n`;
    const caller =
      "import { target, gone } from './target';\n\nexport function useOld(): number {\n  return target() + gone();\n}\n";
    const formerTest =
      "import { gone } from './target';\n\nexport function useWas(): number {\n  return gone();\n}\n";
    const graph = await graphOf({
      base: {
        'src/target.ts': `${target('1')}\nexport function gone(): number {\n  return 0;\n}\n`,
        'src/old.ts': caller,
        'src/was.test.ts': formerTest,
      },
      head: {
        'src/target.ts': target('2'),
        'src/old.test.ts': caller,
        'src/now.ts': formerTest,
      },
      renames: { 'src/old.ts': 'src/old.test.ts', 'src/was.test.ts': 'src/now.ts' },
    });

    expect(graphPaths(graph)).toEqual(['src/now.ts', 'src/target.ts']);
  });

  it(
    'test-attachment: no edge, context symbol or frontier entry is in a test file; the production caller stays',
    async () => {
      const { graph } = await graphFixture('test-attachment');

      expect(graphPaths(graph)).toEqual(['src/cart.ts', 'src/checkout.ts']);
      expect(graph.context.symbols.map(describeSymbol)).toContain(
        'src/checkout.ts#checkout in 1 line 3',
      );
    },
    FIXTURE_TIMEOUT,
  );
});

function baseClass(unit: string): string {
  return [
    'export class X {',
    `  constructor(level: number${unit}) {`,
    '    void level;',
    '  }',
    '}',
    '',
  ].join('\n');
}

function constructorChange(unchanged: Readonly<Record<string, string>>): InMemoryChange {
  return {
    base: { ...unchanged, 'src/x.ts': baseClass('') },
    head: { ...unchanged, 'src/x.ts': baseClass(", unit = 'm'") },
  };
}

function subclassFile(names: readonly string[]): string {
  return `import { X } from './x';\n\n${names.map((name) => `export class ${name} extends X {}\n`).join('\n')}`;
}

describe('buildChangeGraph: subclasses of a changed constructor', () => {
  it('finds subclasses without a constructor at hop 1 and their `new` and `super(...)` sites at hop 2, all flagged', async () => {
    const subclasses = [
      "import { X } from './x';",
      '',
      'export class Y extends X {}',
      '',
      'export class Z extends Y {}',
      '',
      'export class S extends Y {',
      '  constructor() {',
      '    super(1);',
      '  }',
      '}',
      '',
    ].join('\n');
    const use = [
      "import { Y, Z } from './y';",
      '',
      'export function makeY(): Y {',
      '  return new Y(1);',
      '}',
      '',
      'export function makeZ(): Z {',
      '  return new Z(2);',
      '}',
      '',
    ].join('\n');

    expect(
      describeGraph(
        await graphOf(constructorChange({ 'src/y.ts': subclasses, 'src/use.ts': use })),
      ),
    ).toEqual({
      edges: ['src/y.ts#Y call src/x.ts#X.constructor', 'src/y.ts#Z call src/x.ts#X.constructor'],
      contextEdges: [
        'src/use.ts#makeY call src/y.ts#Y',
        'src/use.ts#makeY type-usage src/y.ts#Y',
        'src/use.ts#makeZ call src/y.ts#Z',
        'src/use.ts#makeZ type-usage src/y.ts#Z',
        'src/y.ts#S type-usage src/y.ts#Y',
        'src/y.ts#S.constructor call src/y.ts#Y',
        'src/y.ts#Z type-usage src/y.ts#Y',
      ],
      symbols: [
        'src/use.ts#makeY in 2 line 3 affected',
        'src/use.ts#makeZ in 2 line 7 affected',
        'src/y.ts#S in 2 line 7',
        'src/y.ts#S.constructor in 2 line 8 affected',
        'src/y.ts#Y in 1 line 3 affected',
        'src/y.ts#Z in 1 line 5 affected',
      ],
      frontier: [
        'src/use.ts#makeY depth-limit line 3',
        'src/use.ts#makeZ depth-limit line 7',
        'src/y.ts#S.constructor depth-limit line 8',
      ],
    });
  });

  it('finds the constructor of a class that extends `mixin(X)` or `(X)` at hop 1', async () => {
    const lib = [
      'export function mixin<T extends new (...args: any[]) => object>(Base: T) {',
      '  return class extends Base {};',
      '}',
      '',
    ].join('\n');
    const users = [
      "import { mixin } from './lib';",
      "import { X } from './x';",
      '',
      'export class ViaMixin extends mixin(X) {',
      '  constructor() {',
      '    super(1);',
      '  }',
      '}',
      '',
      'export class ViaParens extends (X) {',
      '  constructor() {',
      '    super(2);',
      '  }',
      '}',
      '',
    ].join('\n');
    const described = describeGraph(
      await graphOf(constructorChange({ 'src/lib.ts': lib, 'src/users.ts': users })),
    );

    expect(described.edges).toEqual([
      'src/users.ts#ViaMixin.constructor call src/x.ts#X.constructor',
      'src/users.ts#ViaParens.constructor call src/x.ts#X.constructor',
    ]);
    expect(described.symbols).toEqual([
      'src/users.ts#ViaMixin.constructor in 1 line 5 affected',
      'src/users.ts#ViaParens.constructor in 1 line 11 affected',
    ]);
  });

  it('stops at a constructor in the middle of the chain and marks the class below it', async () => {
    const chain = [
      "import { X } from './x';",
      '',
      'export class Mid extends X {',
      '  constructor() {',
      '    super(1);',
      '  }',
      '}',
      '',
      'export class Low extends Mid {}',
      '',
      'export function makeLow(): Low {',
      '  return new Low();',
      '}',
      '',
    ].join('\n');

    expect(describeGraph(await graphOf(constructorChange({ 'src/chain.ts': chain })))).toEqual({
      edges: ['src/chain.ts#Mid.constructor call src/x.ts#X.constructor'],
      contextEdges: ['src/chain.ts#Low call src/chain.ts#Mid.constructor'],
      symbols: [
        'src/chain.ts#Low in 2 line 9 affected',
        'src/chain.ts#Mid.constructor in 1 line 4 affected',
      ],
      frontier: ['src/chain.ts#Low depth-limit line 9'],
    });
  });

  it('finds the classes that extend a variable or mixin result holding the class, two levels down included', async () => {
    const lib = [
      "import { X } from './x';",
      '',
      'export function mixin<T extends new (...args: any[]) => object>(Base: T) {',
      '  return class extends Base {};',
      '}',
      '',
      'export const Mixed = mixin(X);',
      '',
      'export const Held = X;',
      '',
    ].join('\n');
    const users = [
      "import { Held, Mixed } from './lib';",
      '',
      'export class FromMixed extends Mixed {}',
      '',
      'export class FromHeld extends Held {}',
      '',
      'export class BelowMixed extends FromMixed {}',
      '',
      'export class BelowHeld extends FromHeld {}',
      '',
    ].join('\n');

    expect(
      describeGraph(await graphOf(constructorChange({ 'src/lib.ts': lib, 'src/users.ts': users })))
        .edges,
    ).toEqual([
      'src/users.ts#BelowHeld call src/x.ts#X.constructor',
      'src/users.ts#BelowMixed call src/x.ts#X.constructor',
      'src/users.ts#FromHeld call src/x.ts#X.constructor',
      'src/users.ts#FromMixed call src/x.ts#X.constructor',
    ]);
  });

  it('finds the classes that extend a default export or a class expression held in a variable', async () => {
    const lib = [
      "import { X } from './x';",
      '',
      'export function mixin<T extends new (...args: any[]) => object>(Base: T) {',
      '  return class extends Base {};',
      '}',
      '',
      'export const Expressed = class extends X {};',
      '',
    ].join('\n');
    const defaulted = [
      "import { mixin } from './lib';",
      "import { X } from './x';",
      '',
      'export default mixin(X);',
      '',
    ].join('\n');
    const users = [
      "import Defaulted from './default';",
      "import { Expressed } from './lib';",
      '',
      'export class FromDefault extends Defaulted {}',
      '',
      'export class FromExpressed extends Expressed {}',
      '',
    ].join('\n');

    expect(
      describeGraph(
        await graphOf(
          constructorChange({
            'src/lib.ts': lib,
            'src/default.ts': defaulted,
            'src/users.ts': users,
          }),
        ),
      ).edges,
    ).toEqual([
      'src/lib.ts#Expressed call src/x.ts#X.constructor',
      'src/users.ts#FromDefault call src/x.ts#X.constructor',
      'src/users.ts#FromExpressed call src/x.ts#X.constructor',
    ]);
  });

  it('flags the `new` sites of a subclass that switches parent', async () => {
    const bases = [
      'export class X {',
      '  constructor(readonly level: number) {}',
      '}',
      '',
      'export class W {',
      '  constructor(readonly name: string) {}',
      '}',
      '',
    ].join('\n');
    const subclass = (parent: string): string =>
      `import { W, X } from './bases';\n\nexport class Y extends ${parent} {}\n\nexport const used = [W, X];\n`;
    const use = [
      "import { Y } from './y';",
      '',
      'export function makeY(): Y {',
      '  return new Y(1 as never);',
      '}',
      '',
    ].join('\n');
    const unchanged = { 'src/bases.ts': bases, 'src/use.ts': use };

    expect(
      describeGraph(
        await graphOf({
          base: { ...unchanged, 'src/y.ts': subclass('X') },
          head: { ...unchanged, 'src/y.ts': subclass('W') },
        }),
      ).symbols,
    ).toContain('src/use.ts#makeY in 1 line 3 affected');
  });

  it('flags only the code that creates a subclass or calls `super(...)` into it, not its other users', async () => {
    const subclasses = [
      "import { X } from './x';",
      '',
      'export class Y extends X {}',
      '',
      'export class Own extends Y {',
      '  constructor() {',
      '    super(1);',
      '  }',
      '}',
      '',
      'export function annotate(value: Y): Y {',
      '  return value;',
      '}',
      '',
      'export function check(value: unknown): boolean {',
      '  return value instanceof Y;',
      '}',
      '',
    ].join('\n');

    expect(
      describeGraph(await graphOf(constructorChange({ 'src/y.ts': subclasses }))).symbols,
    ).toEqual([
      'src/y.ts#Own in 2 line 5',
      'src/y.ts#Own.constructor in 2 line 6 affected',
      'src/y.ts#Y in 1 line 3 affected',
      'src/y.ts#annotate in 2 line 11',
      'src/y.ts#check in 2 line 15',
    ]);
  });

  it('still flags every kind of hop-2 caller through a function whose signature changed', async () => {
    const target = (extra: string): string =>
      `export function target(value: number${extra}): number {\n  return value;\n}\n`;
    const callers = [
      "import { target } from './target';",
      '',
      'export function middle(): number {',
      '  return target(1);',
      '}',
      '',
      'export function calls(): number {',
      '  return middle();',
      '}',
      '',
      'export function refers(): unknown {',
      '  return middle;',
      '}',
      '',
    ].join('\n');

    expect(
      describeGraph(
        await graphOf({
          base: { 'src/target.ts': target(''), 'src/callers.ts': callers },
          head: { 'src/target.ts': target(', scale = 1'), 'src/callers.ts': callers },
        }),
      ).symbols,
    ).toEqual([
      'src/callers.ts#calls in 2 line 7 affected',
      'src/callers.ts#middle in 1 line 3 affected',
      'src/callers.ts#refers in 2 line 11 affected',
    ]);
  });

  it('marks a subclass that is shown but never searched, and gives a type-only user no entry', async () => {
    const names = named('Sub', CALLER_CAP + 1);
    const subclasses = [
      subclassFile(names),
      `export class Zdeep extends ${names[0] ?? ''} {}`,
      '',
      `export function typedOnly(value: ${names[0] ?? ''}): unknown {`,
      '  return value;',
      '}',
      '',
    ].join('\n');
    const described = describeGraph(
      await graphOf(constructorChange({ 'src/subs.ts': subclasses })),
    );

    expect(described.symbols).toContain('src/subs.ts#Zdeep in 2 line 15 affected');
    expect(described.symbols).toContain('src/subs.ts#typedOnly in 2 line 17');
    expect(described.frontier).toEqual([
      'src/subs.ts#Zdeep depth-limit line 15',
      'src/x.ts#X.constructor caller-cap line 2 hidden 1',
    ]);
  });

  it('ends the subclass search on a cycle', async () => {
    const cycles = (marker: string): string =>
      [
        'export interface Marker {}',
        '',
        `export class CycleA extends CycleB${marker} {}`,
        '',
        'export class CycleB extends CycleA {}',
        '',
      ].join('\n');

    expect(
      describeGraph(
        await graphOf({
          base: { 'src/cycles.ts': cycles('') },
          head: { 'src/cycles.ts': cycles(' implements Marker') },
        }),
      ).symbols,
    ).toEqual([
      'src/cycles.ts#CycleB out 1 in 1 line 5 affected',
      'src/cycles.ts#Marker out 1 line 1',
    ]);
  });

  it('finds a mixin whose parameter is typed `typeof X`, and the classes that extend a variable typed so', async () => {
    const mixins = [
      "import { X } from './x';",
      '',
      'export function typedMixin(Base: typeof X) {',
      '  return class extends Base {};',
      '}',
      '',
      'export function pick(): typeof X {',
      '  return X;',
      '}',
      '',
    ].join('\n');
    const held = [
      "import { X } from './x';",
      "import { pick } from './mixins';",
      '',
      'export const Picked: typeof X = pick();',
      '',
      'export class FromPicked extends Picked {}',
      '',
    ].join('\n');

    expect(
      describeGraph(
        await graphOf(constructorChange({ 'src/mixins.ts': mixins, 'src/held.ts': held })),
      ).edges,
    ).toEqual([
      'src/held.ts#FromPicked call src/x.ts#X.constructor',
      'src/mixins.ts#typedMixin call src/x.ts#X.constructor',
    ]);
  });

  it('finds the classes that extend a variable holding a named or wrapped class expression', async () => {
    const held = [
      "import { X } from './x';",
      '',
      'function wrap<T>(base: T): T {',
      '  return base;',
      '}',
      '',
      'export const Named = class Inner extends X {};',
      '',
      'export const Wrapped = wrap(class extends X {});',
      '',
    ].join('\n');
    const subclasses = [
      "import { Named, Wrapped } from './held';",
      '',
      'export class FromNamed extends Named {}',
      '',
      'export class FromWrapped extends Wrapped {}',
      '',
    ].join('\n');

    expect(
      describeGraph(
        await graphOf(constructorChange({ 'src/held.ts': held, 'src/subclasses.ts': subclasses })),
      ).edges,
    ).toEqual([
      'src/held.ts#Named call src/x.ts#X.constructor',
      'src/held.ts#Wrapped call src/x.ts#X.constructor',
      'src/subclasses.ts#FromNamed call src/x.ts#X.constructor',
      'src/subclasses.ts#FromWrapped call src/x.ts#X.constructor',
    ]);
  });

  it('flags the users of a class held in a variable as it flags those of a class declaration', async () => {
    const classes = [
      "import { X } from './x';",
      '',
      'export const Held = class extends X {};',
      '',
      'export class Declared extends X {}',
      '',
    ].join('\n');
    const use = [
      "import { Declared, Held } from './classes';",
      '',
      'export function isHeld(value: unknown): boolean {',
      '  return value instanceof Held;',
      '}',
      '',
      'export function isDeclared(value: unknown): boolean {',
      '  return value instanceof Declared;',
      '}',
      '',
      'export function makeHeld(): object {',
      '  return new Held(1);',
      '}',
      '',
    ].join('\n');

    expect(
      describeGraph(
        await graphOf(constructorChange({ 'src/classes.ts': classes, 'src/use.ts': use })),
      ).symbols,
    ).toEqual([
      'src/classes.ts#Declared in 1 line 5 affected',
      'src/classes.ts#Held in 1 line 3 affected',
      'src/use.ts#isDeclared in 2 line 7',
      'src/use.ts#isHeld in 2 line 3',
      'src/use.ts#makeHeld in 2 line 11 affected',
    ]);
  });

  it('lists no gap for an unchanged class whose base is not known', async () => {
    const legacy = [
      'declare const loose: any;',
      '',
      'export class Legacy extends loose.Base {}',
      '',
    ].join('\n');
    const make = (argument: string): string =>
      [
        "import { Legacy } from './legacy';",
        '',
        'export function make(): object {',
        `  return new Legacy(${argument});`,
        '}',
        '',
      ].join('\n');
    const graph = describeGraph(
      await graphOf({
        base: { 'src/legacy.ts': legacy, 'src/make.ts': make('1') },
        head: { 'src/legacy.ts': legacy, 'src/make.ts': make('2') },
      }),
    );

    expect(graph.edges).toEqual(['src/make.ts#make call src/legacy.ts#Legacy']);
    expect(graph.contextEdges).toEqual(['src/legacy.ts#Legacy reference src/legacy.ts#loose']);
    expect(graph.symbols).toEqual([
      'src/legacy.ts#Legacy out 1 line 3',
      'src/legacy.ts#loose out 2 line 1',
    ]);
  });

  it('passes over a use of the class in a doc comment above a top-level statement', async () => {
    const docs = [
      "import { X } from './x';",
      '',
      '/** See {@link X}. */',
      'export class Y extends X {}',
      '',
      '/** @throws {X} when missing */',
      'export function makeY(): Y {',
      '  return new Y(1);',
      '}',
      '',
    ].join('\n');
    const typed = [
      "import { X } from './x';",
      '',
      '/** @type {typeof X} */',
      'export let held;',
      '',
    ].join('\n');
    const unchanged = { 'src/docs.ts': docs, 'src/typed.js': typed };

    expect(
      describeGraph(
        await graphOf({
          ...constructorChange(unchanged),
          compilerOptions: { allowJs: true, checkJs: true },
        }),
      ).contextEdges,
    ).toEqual([
      'src/docs.ts#makeY call src/docs.ts#Y',
      'src/docs.ts#makeY type-usage src/docs.ts#Y',
    ]);
  });

  it('shows the first subclasses by key, whatever their declaration order, the same on every run', async () => {
    const names = named('Sub', CALLER_CAP + 3);
    const change = constructorChange({ 'src/subs.ts': subclassFile([...names].reverse()) });
    const first = await graphOf(change);
    const second = await graphOf(change);
    const described = describeGraph(first);

    expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    expect(described.edges).toEqual(
      names.slice(0, CALLER_CAP).map((name) => `src/subs.ts#${name} call src/x.ts#X.constructor`),
    );
    expect(described.frontier).toEqual(['src/x.ts#X.constructor caller-cap line 2 hidden 3']);
  });

  it('searches from a class without a constructor only one level down, and not through type arguments', async () => {
    const base = (marker: string): string =>
      [
        'export interface Marker {}',
        '',
        `export class Base${marker} {}`,
        '',
        'export class Repo<T> {',
        '  item?: T;',
        '}',
        '',
      ].join('\n');
    const subclasses = [
      "import { Base, Repo } from './base';",
      '',
      'export class One extends Base {}',
      '',
      'export class Two extends One {}',
      '',
      'export class Three extends Two {}',
      '',
      'export class Items extends Repo<Base> {}',
      '',
    ].join('\n');
    const { projects, files } = inMemoryChange({
      base: { 'src/base.ts': base(''), 'src/subclasses.ts': subclasses },
      head: { 'src/base.ts': base(' implements Marker'), 'src/subclasses.ts': subclasses },
    });
    const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });
    const { project } = projects.head;
    const original = project.getLanguageService.bind(project);
    let searches = 0;

    project.getLanguageService = () => {
      const service = original();
      const inner = service.compilerObject;
      const findReferences = inner.findReferences.bind(inner);

      inner.findReferences = (fileName, position) => {
        searches += 1;

        return findReferences(fileName, position);
      };

      return service;
    };

    const graph = await buildChangeGraph({ projects, files, changes, linkedResources });

    expect(describeGraph(graph)).toEqual({
      edges: [
        'src/base.ts#Base type-usage src/base.ts#Marker',
        'src/subclasses.ts#Items type-usage src/base.ts#Base',
        'src/subclasses.ts#One type-usage src/base.ts#Base',
      ],
      contextEdges: [],
      symbols: [
        'src/base.ts#Marker out 1 line 1',
        'src/subclasses.ts#Items in 1 line 9 affected',
        'src/subclasses.ts#One in 1 line 3 affected',
      ],
      frontier: [],
    });
    expect(searches).toBe(1);
  });

  it('stops searching for subclasses promptly once the signal is aborted', async () => {
    const { projects, files } = inMemoryChange(
      constructorChange({ 'src/subs.ts': subclassFile(named('Sub', 4)) }),
    );
    const { changes, linkedResources } = await mapHunksToSymbols({ projects, files });
    const controller = new AbortController();
    const { project } = projects.head;
    const original = project.getLanguageService.bind(project);
    let searches = 0;

    project.getLanguageService = () => {
      const service = original();
      const inner = service.compilerObject;
      const findReferences = inner.findReferences.bind(inner);

      inner.findReferences = (fileName, position) => {
        searches += 1;

        if (searches === 2) {
          controller.abort(new Error('stopped'));
        }

        return findReferences(fileName, position);
      };

      return service;
    };

    await expect(
      buildChangeGraph({ projects, files, changes, linkedResources, signal: controller.signal }),
    ).rejects.toThrow('stopped');
    expect(searches).toBe(2);
  });
});
