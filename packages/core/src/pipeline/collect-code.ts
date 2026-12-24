import { isUtf8 } from 'node:buffer';
import { createReadStream, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import {
  FileDiffStatus,
  LeftOutReason,
  MAX_CONTENT_BYTES,
  Side,
  StoryStepType,
  type DiffHunk,
  type FileCode,
  type FileDiff,
  type ReviewPackage,
  type SetAsideFile,
  type SideCode,
  type Walkthrough,
} from '../types/index.js';
import { compareCodePoints, errorCode, UNKNOWN_ERROR } from '../util/index.js';
import { compareFileDiffs, lineKeys, pathOf } from './file-diffs.js';
import { headPaths, oldPaths, renamedPaths } from './head-paths.js';

export interface CollectCodeOptions {
  /** The finished Walkthrough: it decides which files are needed. */
  walkthrough: Walkthrough;
  /** Every changed file, as parsed. */
  files: readonly FileDiff[];
  /** The folder each side is checked out in. */
  checkouts: Readonly<Record<Side, string>>;
  signal?: AbortSignal;
}

type Checkouts = CollectCodeOptions['checkouts'];
type SidePaths = Partial<Record<Side, string>>;

interface LeftOut {
  leftOut: LeftOutReason;
}

interface CheckoutFile {
  checkouts: Checkouts;
  side: Side;
  filePath: string;
}

interface NamedFile {
  repoId: string;
  filePath: string;
  sidesWithCode: Set<Side>;
}

const BINARY_CHECK_BYTES = 8_000;
const NUL = 0;

async function reading<T>(
  { checkouts, side, filePath }: CheckoutFile,
  read: (path: string) => Promise<T>,
): Promise<T> {
  try {
    return await read(join(checkouts[side], filePath));
  } catch (error) {
    throw new Error(
      `${filePath} could not be read in ${side} (${errorCode(error) ?? UNKNOWN_ERROR})`,
    );
  }
}

function fileSize(path: string): number | undefined {
  const found = statSync(path, { throwIfNoEntry: false });

  return found?.isFile() === true ? found.size : undefined;
}

function firstBytes(path: string): Promise<Uint8Array> {
  return buffer(createReadStream(path, { end: BINARY_CHECK_BYTES - 1 }));
}

async function contentOf(path: string, size: number): Promise<{ text: string } | LeftOut> {
  const isTooLarge = size > MAX_CONTENT_BYTES;
  const bytes = isTooLarge ? await firstBytes(path) : await readFile(path);

  if (bytes.subarray(0, BINARY_CHECK_BYTES).includes(NUL)) {
    return { leftOut: LeftOutReason.binary };
  }

  if (isTooLarge) {
    return { leftOut: LeftOutReason.tooLarge };
  }

  return isUtf8(bytes)
    ? { text: new TextDecoder().decode(bytes) }
    : { leftOut: LeftOutReason.notUtf8 };
}

function pathsWith(files: readonly FileDiff[], status: FileDiffStatus): Set<string> {
  return new Set(files.filter((file) => file.status === status).map(pathOf));
}

function sidePathsOf(files: readonly FileDiff[]): (filePath: string) => SidePaths {
  const renamedFrom = oldPaths(renamedPaths(files));
  const added = pathsWith(files, FileDiffStatus.added);
  const deleted = pathsWith(files, FileDiffStatus.deleted);

  return (filePath) => {
    const isOnBase = !added.has(filePath) || deleted.has(filePath);
    const isOnHead = !deleted.has(filePath) || added.has(filePath);

    return {
      ...(isOnBase ? { [Side.base]: renamedFrom.get(filePath) ?? filePath } : {}),
      ...(isOnHead ? { [Side.head]: filePath } : {}),
    };
  };
}

function namedFiles({ walkthrough, files }: CollectCodeOptions): NamedFile[] {
  const headPathOf = headPaths(files);
  const named = new Map<string, NamedFile>();

  const fileOf = (repoId: string, filePath: string): NamedFile => {
    const key = `${repoId}\n${filePath}`;
    const file = named.get(key) ?? { repoId, filePath, sidesWithCode: new Set() };

    named.set(key, file);

    return file;
  };

  for (const { symbol, ranges } of walkthrough.symbolRanges) {
    fileOf(symbol.repoId, symbol.filePath);

    for (const { side, filePath } of ranges) {
      const path = side === Side.base ? headPathOf(filePath) : filePath;

      fileOf(symbol.repoId, path).sidesWithCode.add(side);
    }
  }

  return [...named.values()].sort(
    (left, right) =>
      compareCodePoints(left.repoId, right.repoId) ||
      compareCodePoints(left.filePath, right.filePath),
  );
}

async function sideCode(file: CheckoutFile): Promise<SideCode | undefined> {
  return reading(file, async (path) => {
    const size = fileSize(path);

    return size === undefined
      ? undefined
      : { filePath: file.filePath, ...(await contentOf(path, size)) };
  });
}

async function sourceOf(
  { repoId, filePath, sidesWithCode }: NamedFile,
  paths: SidePaths,
  checkouts: Checkouts,
): Promise<FileCode | undefined> {
  const codeOn = async (side: Side): Promise<SideCode | undefined> => {
    const path = paths[side];

    return path === undefined ? undefined : sideCode({ checkouts, side, filePath: path });
  };

  const base = await codeOn(Side.base);
  const head = await codeOn(Side.head);
  const found = { base, head };
  const missing = Object.values(Side).find(
    (side) => sidesWithCode.has(side) && found[side] === undefined,
  );

  if (missing !== undefined) {
    throw new Error(`collectCode: ${filePath} has code on ${missing} but no file (pipeline bug)`);
  }

  if (base === undefined && head === undefined) {
    return undefined;
  }

  return {
    repoId,
    ...(base !== undefined ? { base } : {}),
    ...(head !== undefined ? { head } : {}),
  };
}

function hunksInWalkthrough({ stories, mechanicalChanges }: Walkthrough): DiffHunk[] {
  const steps = stories.flatMap((story) =>
    story.steps.flatMap((step) =>
      step.type === StoryStepType.full ? step.step.symbolChange.hunks : [],
    ),
  );

  return [...steps, ...mechanicalChanges.flatMap((entry) => entry.hunks ?? [])];
}

function setAsideDiffs({ walkthrough, files }: CollectCodeOptions): FileDiff[] {
  const shown = new Set(lineKeys(hunksInWalkthrough(walkthrough)));
  const listed = new Set(
    walkthrough.mechanicalChanges
      .filter((entry) => entry.hunks !== undefined)
      .map((entry) => entry.filePath),
  );

  const isShown = (file: FileDiff): boolean =>
    file.hunks.length === 0
      ? !file.binary && listed.has(pathOf(file))
      : lineKeys(file.hunks).every((key) => shown.has(key));

  return files.filter((file) => !isShown(file)).sort(compareFileDiffs);
}

function byteLength(hunks: readonly DiffHunk[]): number {
  return Buffer.byteLength(hunks.flatMap((hunk) => hunk.lines).join('\n'));
}

async function isTextOnEachSide(
  { status, oldPath, newPath }: FileDiff,
  checkouts: Checkouts,
): Promise<boolean> {
  const found: CheckoutFile[] = [
    ...(status === FileDiffStatus.added ? [] : [{ checkouts, side: Side.base, filePath: oldPath }]),
    ...(status === FileDiffStatus.deleted
      ? []
      : [{ checkouts, side: Side.head, filePath: newPath }]),
  ];
  const isText = async (path: string): Promise<boolean> =>
    fileSize(path) === undefined || isUtf8(await readFile(path));

  for (const file of found) {
    if (!(await reading(file, isText))) {
      return false;
    }
  }

  return true;
}

async function diffOf(
  file: FileDiff,
  checkouts: Checkouts,
): Promise<{ hunks: DiffHunk[] } | LeftOut> {
  if (file.binary) {
    return { leftOut: LeftOutReason.binary };
  }

  if (byteLength(file.hunks) > MAX_CONTENT_BYTES) {
    return { leftOut: LeftOutReason.tooLarge };
  }

  return file.hunks.length === 0 || (await isTextOnEachSide(file, checkouts))
    ? { hunks: file.hunks }
    : { leftOut: LeftOutReason.notUtf8 };
}

async function setAsideFile(file: FileDiff, checkouts: Checkouts): Promise<SetAsideFile> {
  return {
    repoId: file.repoId,
    filePath: pathOf(file),
    ...(file.status === FileDiffStatus.renamed ? { oldFilePath: file.oldPath } : {}),
    status: file.status,
    ...(await diffOf(file, checkouts)),
  };
}

/**
 * Reads the code the Walkthrough points at from the checkouts, and gathers
 * the changes it doesn't hold. Throws, as a pipeline bug, when a file with a
 * symbol's lines is not in its checkout. Rejects with the signal's reason
 * once `signal` is aborted.
 */
export async function collectCode(
  options: CollectCodeOptions,
): Promise<Pick<ReviewPackage, 'sources' | 'setAside'>> {
  const { files, checkouts, signal } = options;
  const pathsOf = sidePathsOf(files);
  const sources: FileCode[] = [];
  const setAside: SetAsideFile[] = [];

  for (const file of namedFiles(options)) {
    signal?.throwIfAborted();

    const source = await sourceOf(file, pathsOf(file.filePath), checkouts);

    sources.push(...(source === undefined ? [] : [source]));
  }

  for (const file of setAsideDiffs(options)) {
    signal?.throwIfAborted();
    setAside.push(await setAsideFile(file, checkouts));
  }

  signal?.throwIfAborted();

  return { sources, setAside };
}
