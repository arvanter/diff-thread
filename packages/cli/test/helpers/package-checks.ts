import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import {
  ChangeKind,
  FileDiffStatus,
  Side,
  StoryStepType,
  changedLineNumbers,
  symbolIdToKey,
  type CodeRange,
  type DiffHunk,
  type FileCode,
  type FileDiff,
  type ReviewPackage,
  type SetAsideFile,
  type SymbolChange,
  type SymbolId,
  type SymbolRanges,
  type Walkthrough,
} from '@diffthread/core';

export interface PackageCheck {
  /** The fixture's folder, which holds `base` and `head`. */
  fixtureDir: string;
  reviewPackage: ReviewPackage;
  files: readonly FileDiff[];
}

export function byCodePoint(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}

export function pathOf(file: FileDiff): string {
  return file.status === FileDiffStatus.deleted ? file.oldPath : file.newPath;
}

export function lineKeys(hunks: readonly DiffHunk[]): string[] {
  return hunks.flatMap((hunk) => {
    const { base, head } = changedLineNumbers(hunk);

    return [
      ...base.map((line) => `${hunk.filePath}|${Side.base}|${String(line)}`),
      ...head.map((line) => `${hunk.filePath}|${Side.head}|${String(line)}`),
    ];
  });
}

export function symbolChanges(walkthrough: Walkthrough): SymbolChange[] {
  return [
    ...walkthrough.stories.flatMap((story) =>
      story.steps.flatMap((step) =>
        step.type === StoryStepType.full ? [step.step.symbolChange] : [],
      ),
    ),
    ...walkthrough.unclassifiedChanges,
  ];
}

function sortedUnique(values: readonly string[]): string[] {
  return [...new Set(values)].sort(byCodePoint);
}

function without(values: readonly string[], known: Iterable<string>): string[] {
  const skipped = new Set(known);

  return sortedUnique(values.filter((value) => !skipped.has(value)));
}

function isSymbolId(value: object): value is SymbolId {
  return 'repoId' in value && 'filePath' in value && 'qualifiedName' in value;
}

function symbolIdsIn(value: unknown): SymbolId[] {
  if (typeof value !== 'object' || value === null) {
    return [];
  }

  return [...(isSymbolId(value) ? [value] : []), ...Object.values(value).flatMap(symbolIdsIn)];
}

function headPaths(files: readonly FileDiff[]): (path: string) => string {
  const renamed = new Map(files.map((file) => [file.oldPath, pathOf(file)]));

  return (path) => renamed.get(path) ?? path;
}

function listProblems(walkthrough: Walkthrough): string[] {
  const listed = walkthrough.symbolRanges.map(({ symbol }) => symbolIdToKey(symbol));
  const wanted = [
    ...symbolChanges(walkthrough).map((change) => change.symbol),
    ...walkthrough.context.symbols.map((entry) => entry.symbol),
  ].map(symbolIdToKey);
  const named = symbolIdsIn(walkthrough).map(symbolIdToKey);

  return [
    ...(isDeepStrictEqual(listed, sortedUnique(wanted))
      ? []
      : ['symbolRanges is not exactly the changed and context symbols, each once, sorted']),
    ...without(named, listed).map((key) => `${key} is named but has no ranges`),
  ];
}

function changeKinds(walkthrough: Walkthrough, key: string): ChangeKind[] {
  const own = symbolChanges(walkthrough)
    .filter((change) => symbolIdToKey(change.symbol) === key)
    .map((change) => change.change);
  const owner = key.lastIndexOf('.');

  return own.length > 0 || owner < key.lastIndexOf('#')
    ? own
    : changeKinds(walkthrough, key.slice(0, owner));
}

function expectedSides(walkthrough: Walkthrough, key: string): string[] {
  const kinds = changeKinds(walkthrough, key);

  if (kinds.length > 0 && kinds.every((kind) => kind === ChangeKind.added)) {
    return [Side.head];
  }

  return kinds.length > 0 && kinds.every((kind) => kind === ChangeKind.removed)
    ? [Side.base]
    : [Side.base, Side.head];
}

function follows(previous: CodeRange, next: CodeRange): boolean {
  const order =
    byCodePoint(previous.side, next.side) || byCodePoint(previous.filePath, next.filePath);

  return order === 0 ? next.startLine > previous.endLine + 1 : order < 0;
}

function rangeProblems(walkthrough: Walkthrough): string[] {
  return walkthrough.symbolRanges.flatMap(({ symbol, ranges }) => {
    const key = symbolIdToKey(symbol);
    const sides = sortedUnique(ranges.map((range) => range.side));

    return [
      ...(isDeepStrictEqual(sides, expectedSides(walkthrough, key))
        ? []
        : [`${key} has lines on ${sides.join(' and ') || 'no side'}`]),
      ...(ranges.every((range, index) => {
        const previous = ranges[index - 1];

        return previous === undefined || follows(previous, range);
      })
        ? []
        : [`${key} has ranges that overlap, touch or are not sorted`]),
    ];
  });
}

function linesOf(file: FileCode, side: Side): number | undefined {
  const code = file[side];

  return code !== undefined && 'text' in code
    ? code.text.split('\n').length - Number(code.text.endsWith('\n'))
    : undefined;
}

function sidesOf(name: string, files: readonly FileDiff[]): Side[] {
  const absentFrom = { [Side.base]: FileDiffStatus.added, [Side.head]: FileDiffStatus.deleted };
  const statuses = files.filter((file) => pathOf(file) === name).map((file) => file.status);

  return Object.values(Side).filter(
    (side) => statuses.length === 0 || statuses.some((status) => status !== absentFrom[side]),
  );
}

function sourceProblems({ fixtureDir, reviewPackage, files }: PackageCheck): string[] {
  const { walkthrough, sources } = reviewPackage;
  const headPathOf = headPaths(files);
  const oldPathOf = new Map(files.map((file) => [pathOf(file), file.oldPath]));
  const nameOf = (source: FileCode): string =>
    source.head?.filePath ?? headPathOf(source.base?.filePath ?? '');
  const wanted = walkthrough.symbolRanges.flatMap(({ symbol, ranges }) => [
    symbol.filePath,
    ...ranges.map(({ side, filePath }) => (side === Side.base ? headPathOf(filePath) : filePath)),
  ]);

  const textProblems = sources.flatMap((source) =>
    Object.values(Side).flatMap((side) => {
      const name = nameOf(source);
      const path = side === Side.base ? (oldPathOf.get(name) ?? name) : name;
      const code = source[side];
      const isOnSide = sidesOf(name, files).includes(side);

      if (code === undefined || !isOnSide) {
        return (code !== undefined) === isOnSide ? [] : [`${name}: wrong ${side} side`];
      }

      return code.filePath === path &&
        (!('text' in code) || code.text === readFileSync(`${fixtureDir}/${side}/${path}`, 'utf8'))
        ? []
        : [`${name}: ${side} is not the file's own path and text`];
    }),
  );

  return [
    ...(isDeepStrictEqual(sources.map(nameOf), sortedUnique(wanted))
      ? []
      : ['sources is not exactly the files with a listed symbol, each once, sorted']),
    ...textProblems,
  ];
}

function rangesOutsideText({ walkthrough, sources }: ReviewPackage): string[] {
  return walkthrough.symbolRanges.flatMap(({ symbol, ranges }) =>
    ranges.flatMap(({ side, filePath, startLine, endLine }) => {
      const source = sources.find((file) => file[side]?.filePath === filePath);
      const last = source === undefined ? 0 : (linesOf(source, side) ?? endLine);

      return startLine >= 1 && startLine <= endLine && endLine <= last
        ? []
        : [
            `${symbolIdToKey(symbol)}: ${side} ${filePath} ${String(startLine)}-${String(endLine)} is not in the text`,
          ];
    }),
  );
}

function covers(entry: SymbolRanges | undefined, place: Omit<CodeRange, 'endLine'>): boolean {
  return (entry?.ranges ?? []).some(
    (range) =>
      range.side === place.side &&
      range.filePath === place.filePath &&
      range.startLine <= place.startLine &&
      range.endLine >= place.startLine,
  );
}

function hasCode(text: string): boolean {
  return /\S/u.test(text.slice(1));
}

function codeLinesOf(hunk: DiffHunk): { side: Side; line: number }[] {
  const { base, head } = changedLineNumbers(hunk);
  const removed = hunk.lines.filter((text) => text.startsWith('-'));
  const added = hunk.lines.filter((text) => text.startsWith('+'));

  return [
    ...base.flatMap((line, index) =>
      hasCode(removed[index] ?? '') ? [{ side: Side.base, line }] : [],
    ),
    ...head.flatMap((line, index) =>
      hasCode(added[index] ?? '') ? [{ side: Side.head, line }] : [],
    ),
  ];
}

function changedLinesOutsideRanges({ reviewPackage, files }: PackageCheck): string[] {
  const { walkthrough } = reviewPackage;
  const oldPathOf = new Map(files.map((file) => [pathOf(file), file.oldPath]));

  return symbolChanges(walkthrough).flatMap(({ symbol, hunks }) => {
    const key = symbolIdToKey(symbol);
    const entry = walkthrough.symbolRanges.find((found) => symbolIdToKey(found.symbol) === key);

    return hunks.flatMap((hunk) =>
      codeLinesOf(hunk).flatMap(({ side, line }) => {
        const filePath =
          side === Side.base ? (oldPathOf.get(hunk.filePath) ?? hunk.filePath) : hunk.filePath;

        return covers(entry, { side, filePath, startLine: line })
          ? []
          : [
              `${key}: its changed line ${side} ${filePath} ${String(line)} is in none of its ranges`,
            ];
      }),
    );
  });
}

function setAsideContent(file: FileDiff, found: SetAsideFile | undefined): SetAsideFile {
  return {
    repoId: file.repoId,
    filePath: pathOf(file),
    ...(file.status === FileDiffStatus.renamed ? { oldFilePath: file.oldPath } : {}),
    status: file.status,
    ...(found !== undefined && 'leftOut' in found
      ? { leftOut: found.leftOut }
      : { hunks: file.hunks }),
  };
}

function setAsideProblems({ reviewPackage, files }: PackageCheck): string[] {
  const { walkthrough, setAside } = reviewPackage;
  const entries = walkthrough.mechanicalChanges;
  const namedOnly = [
    ...entries.filter((entry) => entry.hunks === undefined),
    ...walkthrough.testChanges,
  ].map((entry) => entry.filePath);
  const shown = new Set(
    lineKeys([
      ...symbolChanges(walkthrough).flatMap((change) => change.hunks),
      ...entries.flatMap((entry) => entry.hunks ?? []),
    ]),
  );
  const wanted = files.filter(
    (file) =>
      file.binary ||
      namedOnly.includes(pathOf(file)) ||
      lineKeys(file.hunks).some((line) => !shown.has(line)),
  );
  const paths = setAside.map((file) => file.filePath);

  return [
    ...(isDeepStrictEqual(paths, wanted.map(pathOf).sort(byCodePoint))
      ? []
      : ['setAside is not exactly the files the Walkthrough shows none or only some of, sorted']),
    ...wanted.flatMap((file) => {
      const found = setAside.find(
        (candidate) => candidate.filePath === pathOf(file) && candidate.status === file.status,
      );

      return isDeepStrictEqual(found, setAsideContent(file, found))
        ? []
        : [`${pathOf(file)}: set aside with another path, status or diff than its own`];
    }),
  ];
}

/** Each file, or side of one, the package holds no content of, with the reason. */
export function leftOutOf({ sources, setAside }: ReviewPackage): string[] {
  return [
    ...sources.flatMap((source) =>
      Object.values(Side).flatMap((side) => {
        const code = source[side];

        return code !== undefined && 'leftOut' in code
          ? [`${side} ${code.filePath}: ${code.leftOut}`]
          : [];
      }),
    ),
    ...setAside.flatMap((file) =>
      'leftOut' in file ? [`set aside ${file.filePath}: ${file.leftOut}`] : [],
    ),
  ];
}

/** Everything wrong with a fixture's review package, judged from its output, its diff and its folders. */
export function packageProblems(check: PackageCheck): string[] {
  const { walkthrough } = check.reviewPackage;

  return [
    ...listProblems(walkthrough),
    ...rangeProblems(walkthrough),
    ...rangesOutsideText(check.reviewPackage),
    ...changedLinesOutsideRanges(check),
    ...sourceProblems(check),
    ...setAsideProblems(check),
  ];
}
