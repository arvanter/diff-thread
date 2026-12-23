import {
  Side,
  symbolIdToKey,
  type CodeRange,
  type FileDiff,
  type SymbolId,
  type SymbolRanges,
} from '../types/index.js';
import { compareCodePoints, errorCode, UNKNOWN_ERROR } from '../util/index.js';
import type { TargetSide } from './edge-targets.js';
import { oldPaths, renamedPaths } from './head-paths.js';
import { lastLineOf, lineOf } from './line-span.js';
import {
  continues,
  nameKey,
  type LinkedResource,
  type LinkedResources,
  type ResourceOwner,
} from './resource-owners.js';
import { MODULE_SYMBOL } from './symbol-index.js';

export interface RangeSources {
  sides: Readonly<Record<Side, TargetSide>>;
  linkedResources: LinkedResources;
  files: readonly FileDiff[];
}

export interface RangeTable {
  table: SymbolRanges[];
  warnings: Record<Side, string[]>;
}

type Lines = Pick<CodeRange, 'startLine' | 'endLine'>;

interface Place {
  filePath: string;
  lines: Lines[];
}

type PathsByKey = ReadonlyMap<string, readonly string[]>;

interface SideFiles {
  side: TargetSide;
  pathsOf: (headPath: string) => string[];
  linkedPaths: PathsByKey;
  warnings: string[];
}

function joinTouching(linesInOrder: readonly Lines[]): Lines[] {
  const runs: Lines[] = [];

  for (const { startLine, endLine } of linesInOrder) {
    const last = runs[runs.length - 1];

    if (last !== undefined && startLine <= last.endLine + 1) {
      last.endLine = Math.max(last.endLine, endLine);
    } else {
      runs.push({ startLine, endLine });
    }
  }

  return runs;
}

function declaredIn(side: TargetSide, filePath: string, qualifiedName: string): Place[] {
  const file = side.sourceFile(filePath);

  if (file === undefined) {
    return [];
  }

  const entry = side.index(file).entries.find((found) => found.qualifiedName === qualifiedName);

  if (entry === undefined) {
    return qualifiedName === MODULE_SYMBOL ? [{ filePath, lines: [] }] : [];
  }

  const lines = entry.spans.map(({ start, end }) => ({
    startLine: lineOf(file, start),
    endLine: lineOf(file, end - 1),
  }));

  return [{ filePath, lines: joinTouching(lines) }];
}

function wholeFile({ side, warnings }: SideFiles, filePath: string): Place {
  const fileSystem = side.loaded.project.getFileSystem();

  try {
    const text = fileSystem.readFileSync(`${side.loaded.root}/${filePath}`);

    return { filePath, lines: [{ startLine: 1, endLine: lastLineOf(text) }] };
  } catch (error) {
    warnings.push(
      `${side.headPathOf(filePath)}: could not be read (${errorCode(error) ?? UNKNOWN_ERROR}), so its lines are not known`,
    );

    return { filePath, lines: [] };
  }
}

function placesOn(files: SideFiles, symbol: SymbolId): Place[] {
  return [
    ...files
      .pathsOf(symbol.filePath)
      .flatMap((path) => declaredIn(files.side, path, symbol.qualifiedName)),
    ...(files.linkedPaths.get(nameKey(symbol)) ?? []).map((path) => wholeFile(files, path)),
  ];
}

function pathsByKey(files: readonly { key: string; path: string }[]): PathsByKey {
  const paths = new Map<string, string[]>();

  for (const { key, path } of files) {
    paths.set(key, [...(paths.get(key) ?? []), path]);
  }

  return paths;
}

function ownerOf(
  { kind, users }: LinkedResource,
  side: TargetSide,
): Pick<ResourceOwner, 'kind' | 'usedBy'> {
  return {
    kind,
    usedBy: users.map((user) => ({ ...user, filePath: side.headPathOf(user.filePath) })),
  };
}

function baseLinkedPaths({ sides, linkedResources }: RangeSources): PathsByKey {
  const onHead = new Map(linkedResources.head.map((resource) => [resource.path, resource]));

  return pathsByKey(
    linkedResources.base.flatMap((resource) => {
      const next = onHead.get(sides.base.headPathOf(resource.path));
      const isContinued =
        next !== undefined && continues(ownerOf(resource, sides.base), ownerOf(next, sides.head));
      const keys = [resource, ...(isContinued ? [next] : [])].map(({ symbol }) => nameKey(symbol));

      return [...new Set(keys)].map((key) => ({ key, path: resource.path }));
    }),
  );
}

function sideFiles(sources: RangeSources): Record<Side, SideFiles> {
  const { sides, linkedResources, files } = sources;
  const renamedFrom = oldPaths(renamedPaths(files));

  return {
    [Side.base]: {
      side: sides.base,
      pathsOf: (headPath) =>
        [headPath, renamedFrom.get(headPath) ?? headPath].filter(
          (path, index, paths) =>
            sides.base.headPathOf(path) === headPath && paths.indexOf(path) === index,
        ),
      linkedPaths: baseLinkedPaths(sources),
      warnings: [],
    },
    [Side.head]: {
      side: sides.head,
      pathsOf: (headPath) => [headPath],
      linkedPaths: pathsByKey(
        linkedResources.head.map(({ symbol, path }) => ({ key: nameKey(symbol), path })),
      ),
      warnings: [],
    },
  };
}

function rangesOf(symbol: SymbolId, files: Readonly<Record<Side, SideFiles>>): CodeRange[] {
  const places = Object.values(Side)
    .flatMap((side) => placesOn(files[side], symbol).map((place) => ({ side, ...place })))
    .sort(
      (left, right) =>
        compareCodePoints(left.side, right.side) ||
        compareCodePoints(left.filePath, right.filePath),
    );

  if (places.length === 0) {
    throw new Error(`symbolRanges: ${nameKey(symbol)} has no code on either side (pipeline bug)`);
  }

  return places.flatMap(({ side, filePath, lines }) =>
    lines.map((run) => ({ side, filePath, ...run })),
  );
}

export function symbolRanges(symbols: readonly SymbolId[], sources: RangeSources): RangeTable {
  const files = sideFiles(sources);
  const byKey = new Map(symbols.map((symbol) => [symbolIdToKey(symbol), symbol]));
  const table = [...byKey]
    .sort(([left], [right]) => compareCodePoints(left, right))
    .map(([, symbol]) => ({ symbol, ranges: rangesOf(symbol, files) }));

  return { table, warnings: { base: files.base.warnings, head: files.head.warnings } };
}
