import { afterAll, describe, expect, it } from 'vitest';
import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { changedLineNumbers } from '../src/pipeline/hunk-slices.js';
import type { LoadedProjects, LoadedSide } from '../src/pipeline/index.js';
import type { DiffHunk, SymbolChange } from '../src/types/index.js';
import { compareCodePoints } from '../src/util/index.js';
import {
  fixturesRoot,
  mapFixture,
  type MapFixtureOptions,
  type MappedFixture,
} from './helpers/map-fixture.js';

const FULL_INSTALL = {
  installed: 'installed',
  links: { '@acme/shared': 'packages/shared' },
};

function range(hunk: DiffHunk): string {
  return `-${String(hunk.oldStart)},${String(hunk.oldLines)} +${String(hunk.newStart)},${String(hunk.newLines)}`;
}

function signatures(change: SymbolChange): string {
  switch (change.change) {
    case 'added':
      return `after=${JSON.stringify(change.signatureAfter)}`;
    case 'removed':
      return `before=${JSON.stringify(change.signatureBefore)}`;
    case 'modified':
      return `signature=${JSON.stringify(change.signature)}`;
    case 'signature-changed':
      return `before=${JSON.stringify(change.signatureBefore)} after=${JSON.stringify(change.signatureAfter)}`;
  }
}

function describeChange(change: SymbolChange): string {
  const moved = change.oldFilePath === undefined ? '' : ` from ${change.oldFilePath}`;

  return `${change.symbol.filePath}#${change.symbol.qualifiedName}${moved} ${change.kind} ${change.change} ${change.hunks.map(range).join(' ')}`;
}

function outline(mapped: MappedFixture): {
  changes: string[];
  formattingOnly: string[];
  unattributed: string[];
} {
  return {
    changes: mapped.result.changes.map(describeChange),
    formattingOnly: mapped.result.formattingOnly.map(describeChange),
    unattributed: mapped.result.unattributedHunks.map(
      (entry) => `${entry.hunk.filePath} ${entry.reason} ${range(entry.hunk)}`,
    ),
  };
}

function lineKeys(hunks: DiffHunk[]): string[] {
  return hunks
    .flatMap((hunk) => {
      const { base, head } = changedLineNumbers(hunk);

      return [
        ...base.map((line) => `${hunk.filePath}|base|${String(line)}`),
        ...head.map((line) => `${hunk.filePath}|head|${String(line)}`),
      ];
    })
    .sort(compareCodePoints);
}

function outputHunks(mapped: MappedFixture): DiffHunk[] {
  const { changes, formattingOnly, unattributedHunks } = mapped.result;

  return [
    ...changes.flatMap((change) => change.hunks),
    ...formattingOnly.flatMap((change) => change.hunks),
    ...unattributedHunks.map((entry) => entry.hunk),
  ];
}

const ALL_FIXTURES: [string, MapFixtureOptions][] = [
  ['simple-call-chain', {}],
  ['changed-interface', {}],
  ['shared-helper', {}],
  ['cycle', {}],
  ['dependency-injection', {}],
  ['mechanical-only', {}],
  ['file-lifecycle', {}],
  ['package-import', { repo: FULL_INSTALL }],
  ['package-import', { repo: FULL_INSTALL, project: 'tsconfig.bundler.json' }],
  ['project-flag', { project: 'apps/web/tsconfig.app.json' }],
  ['anonymous-callback', {}],
  ['module-wiring', {}],
  ['formatting-only', {}],
  ['union-order', {}],
  ['symbol-shapes', {}],
];

describe('mapHunksToSymbols on real fixture repos', { timeout: 300_000 }, () => {
  it('anonymous-callback: callbacks attribute to the method, property and variable around them', async () => {
    expect(outline(await mapFixture('anonymous-callback'))).toEqual({
      changes: [
        'src/handler.ts#handler variable modified -3,5 +3,5',
        'src/user-service.ts#UserService.activeCount method modified -9,6 +9,6',
        'src/user-service.ts#UserService.users$ property modified -4,4 +4,4',
      ],
      formattingOnly: [],
      unattributed: [],
    });
  });

  it('module-wiring: top-level logic goes to the module symbol, the import to outside declarations', async () => {
    expect(outline(await mapFixture('module-wiring'))).toEqual({
      changes: ['src/routes.ts#<module> module modified -4,3 +4,3'],
      formattingOnly: [],
      unattributed: ['src/routes.ts outside-declarations -1,3 +1,3'],
    });
  });

  it('formatting-only: a re-indented, re-wrapped symbol is set aside, a real change is not', async () => {
    expect(outline(await mapFixture('formatting-only'))).toEqual({
      changes: ['src/math.ts#average function modified -5,3 +8,3'],
      formattingOnly: ['src/math.ts#sum function modified -1,3 +1,6'],
      unattributed: [],
    });
  });

  it('union-order: a flipped printed union is not a signature change', async () => {
    const printed: string[] = [];
    const returnType = (side: LoadedSide): string =>
      side.project
        .getSourceFileOrThrow(`${side.root}/src/pick.ts`)
        .getFunctionOrThrow('pick')
        .getReturnType()
        .getText();
    const mapped = await mapFixture('union-order', {
      inspect: (projects) => {
        printed.push(returnType(projects.base), returnType(projects.head));
      },
    });

    expect(printed[0]).not.toBe(printed[1]);
    expect(mapped.result.changes).toMatchObject([
      {
        symbol: { qualifiedName: 'pick' },
        change: 'modified',
        signature: 'export function pick(flag: boolean);',
      },
    ]);
  });

  it('symbol-shapes: names, kinds, slices and signatures for each declaration shape', async () => {
    const mapped = await mapFixture('symbol-shapes');

    expect(outline(mapped)).toEqual({
      changes: [
        'src/constants.ts#<module> module modified -1,1 +1,1',
        'src/constants.ts#RETRIES variable modified -3,2 +3,2',
        'src/default-export.ts#<module> module modified -1,1 +1,1',
        'src/default-export.ts#default variable modified -7,3 +7,3',
        'src/default-export.ts#helper function modified -3,3 +3,3',
        'src/overloads.ts#parse function signature-changed -1,5 +1,6',
        'src/shapes.ts#Shape interface signature-changed -1,3 +1,4',
        'src/shapes.ts#Square class signature-changed -7,1 +8,1',
        'src/shapes.ts#describe function added -11,1 +10,3',
        'src/shapes.ts#legacyArea function removed -9,2 +9,0',
        'src/slicing.ts#first function modified -1,3 +1,3',
        'src/slicing.ts#second function modified -4,3 +4,3',
        'src/temperature.ts#Thermometer.constructor method signature-changed -4,1 +5,1',
        'src/temperature.ts#Thermometer.fahrenheit method modified -10,4 +11,4',
        'src/temperature.ts#Thermometer.label property added -1,2 +1,3',
      ],
      formattingOnly: [],
      unattributed: [],
    });
    expect(mapped.result.changes.map(signatures)).toEqual([
      'signature=""',
      'signature="export const RETRIES;"',
      'signature=""',
      'signature="export default"',
      'signature="function helper(value: number): number;"',
      `before=${JSON.stringify('export function parse(input: string): number;\nexport function parse(input: number): number;\nexport function parse(input: string | number): number;')} after=${JSON.stringify('export function parse(input: string): number;\nexport function parse(input: number): number;\nexport function parse(input: boolean): number;\nexport function parse(input: string | number | boolean): number;')}`,
      `before=${JSON.stringify('export interface Shape {\n    area: number;\n}')} after=${JSON.stringify('export interface Shape {\n    area: number;\n    name: string;\n}')}`,
      `before=${JSON.stringify('export class Square {\n}')} after=${JSON.stringify('export class Square extends Base {\n}')}`,
      'after="export function describe(shape: Shape): string;"',
      'before="export function legacyArea(shape: Shape): number;"',
      'signature="export function first(): number;"',
      'signature="export function second(): number;"',
      `before=${JSON.stringify('constructor(private readonly offset: number);')} after=${JSON.stringify('constructor(private readonly offset: number, private readonly unit = "C");')}`,
      `signature=${JSON.stringify('get fahrenheit(): number;\nset fahrenheit(value: number);')}`,
      'after="readonly label;"',
    ]);
  });

  it('mechanical-only: the whitespace-only function is formatting-only, other files are not in the project', async () => {
    expect(outline(await mapFixture('mechanical-only'))).toEqual({
      changes: [],
      formattingOnly: ['src/greet.ts#greet function modified -1,3 +1,4'],
      unattributed: [
        'package-lock.json not-in-project -1,6 +1,6',
        'tsconfig.json not-in-project -3,7 +3,8',
      ],
    });
  });

  it('file-lifecycle: renamed, deleted and added files keep the right paths; a pure rename gives nothing', async () => {
    expect(outline(await mapFixture('file-lifecycle'))).toEqual({
      changes: [
        'src/extra b/added.ts#isEven function added -0,0 +1,3',
        'src/formatting.ts#formatCount from src/format.ts function modified -7,5 +7,5',
        'src/legacy.ts#legacyGreeting function removed -1,3 +0,0',
      ],
      formattingOnly: [],
      unattributed: [],
    });
  });

  it('project-flag: only the chosen tsconfig program is attributed', async () => {
    expect(
      outline(await mapFixture('project-flag', { project: 'apps/web/tsconfig.app.json' })),
    ).toEqual({
      changes: ['apps/web/src/main.ts#greet function modified -1,3 +1,3'],
      formattingOnly: [],
      unattributed: [
        'apps/admin/src/index.ts not-in-project -0,0 +1,1',
        'apps/admin/tsconfig.json not-in-project -0,0 +1,4',
      ],
    });
  });

  it('package-import: a package-typed helper is modified, never signature-changed', async () => {
    for (const project of [undefined, 'tsconfig.bundler.json']) {
      const mapped = await mapFixture('package-import', {
        repo: FULL_INSTALL,
        ...(project !== undefined ? { project } : {}),
      });

      expect(outline(mapped).changes).toEqual([
        'src/util/helper.ts#helper function modified -1,3 +1,3',
      ]);
    }
  });

  it.each(ALL_FIXTURES)(
    '%s: every changed line lands in exactly one output hunk',
    async (name, options) => {
      const mapped = await mapFixture(name, options);

      expect(lineKeys(outputHunks(mapped))).toEqual(
        lineKeys(mapped.files.flatMap((file) => file.hunks)),
      );
    },
  );

  it.each(['symbol-shapes', 'file-lifecycle', 'module-wiring'])(
    '%s: two runs are deep-equal and sorted by the stated comparators',
    async (name) => {
      const first = await mapFixture(name);
      const second = await mapFixture(name);
      const byPathThenName = (left: SymbolChange, right: SymbolChange): number =>
        compareCodePoints(left.symbol.filePath, right.symbol.filePath) ||
        compareCodePoints(left.symbol.qualifiedName, right.symbol.qualifiedName);
      const byPosition = (left: DiffHunk, right: DiffHunk): number =>
        compareCodePoints(left.filePath, right.filePath) ||
        left.newStart - right.newStart ||
        left.oldStart - right.oldStart;
      const unattributed = first.result.unattributedHunks.map((entry) => entry.hunk);

      expect(second.result).toEqual(first.result);
      expect([...first.result.changes].sort(byPathThenName)).toEqual(first.result.changes);
      expect([...first.result.formattingOnly].sort(byPathThenName)).toEqual(
        first.result.formattingOnly,
      );
      expect([...unattributed].sort(byPosition)).toEqual(unattributed);

      for (const change of [...first.result.changes, ...first.result.formattingOnly]) {
        expect([...change.hunks].sort(byPosition)).toEqual(change.hunks);
      }
    },
  );
});

describe('mapHunksToSymbols with CRLF line endings', { timeout: 300_000 }, () => {
  const copies: string[] = [];

  async function convertToCrlf(dir: string): Promise<void> {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);

      if (entry.isDirectory()) {
        await convertToCrlf(path);
      } else {
        await writeFile(path, (await readFile(path, 'utf8')).replace(/\r?\n/g, '\r\n'));
      }
    }
  }

  async function crlfCopy(name: string): Promise<string> {
    const parent = await mkdtemp(join(tmpdir(), 'diffthread-crlf-fixture-'));
    const copy = join(parent, name);

    copies.push(parent);
    await cp(join(fixturesRoot, name), copy, { recursive: true });
    await convertToCrlf(copy);

    return copy;
  }

  afterAll(async () => {
    await Promise.all(copies.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  it.each(['formatting-only', 'symbol-shapes'])(
    '%s: a repo built with core.autocrlf=true (LF worktrees) and one with CRLF commits classify exactly as the LF run',
    async (name) => {
      const lineEndings: boolean[] = [];

      const recordCrlf = (projects: LoadedProjects): void => {
        for (const side of [projects.base, projects.head]) {
          const [file] = side.projectFiles;

          lineEndings.push(
            side.project
              .getSourceFileOrThrow(`${side.root}/${file ?? ''}`)
              .getFullText()
              .includes('\r\n'),
          );
        }
      };

      const lf = outline(await mapFixture(name));
      const checkout = outline(
        await mapFixture(name, { repo: { autocrlf: true }, inspect: recordCrlf }),
      );
      const committed = outline(await mapFixture(await crlfCopy(name), { inspect: recordCrlf }));

      expect(lineEndings).toEqual([false, false, true, true]);
      expect(checkout).toEqual(lf);
      expect(committed).toEqual(lf);
    },
  );

  it.each(['formatting-only', 'symbol-shapes'])(
    '%s: CRLF commits keep the same signatures',
    async (name) => {
      const lf = await mapFixture(name);
      const committed = await mapFixture(await crlfCopy(name));

      expect(committed.result.changes.map(signatures)).toEqual(lf.result.changes.map(signatures));
    },
  );
});
