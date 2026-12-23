import {
  FileDiffStatus,
  MechanicalReason,
  symbolIdToKey,
  Side,
  type DiffHunk,
  type FileDiff,
  type MechanicalChange,
  type SymbolChange,
  type SymbolId,
  type TestChange,
  type UnresolvedTestImport,
} from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import { TargetSide } from './edge-targets.js';
import { describeLineKey, lineKeys, pathOf } from './file-diffs.js';
import { FileRule, isScriptFile, wholeFileRule } from './file-rules.js';
import { headPaths, oldPaths, renamedPaths } from './head-paths.js';
import { isUnder } from './is-under.js';
import type { LoadedProjects } from './load-projects.js';
import type { UnattributedHunk } from './map-hunks-to-symbols.js';
import { importedSymbols } from './test-imports.js';

export interface BucketMechanicalOptions {
  repoId: string;
  /** Every changed file, including those with no hunks (pure renames, binaries). */
  files: FileDiff[];
  projects: LoadedProjects;
  changes: SymbolChange[];
  formattingOnly: SymbolChange[];
  unattributedHunks: UnattributedHunk[];
}

/** What the added and modified test files import, together. */
export interface ChangedTestImports {
  /** Sorted by symbol key, by code point. */
  imported: SymbolId[];
  /** Sorted by repo id, file path and specifier, by code point. */
  unresolved: UnresolvedTestImport[];
}

export interface BucketMechanicalResult {
  /** `changes` minus every change a bucket takes, in the order given: what the graph and stories get. */
  storyChanges: SymbolChange[];
  /** Sorted by repo id, file path, reason and old file path, by code point. */
  mechanicalChanges: MechanicalChange[];
  /** Sorted by repo id, file path and exercised symbol key, by code point. */
  testChanges: TestChange[];
  changedTests: ChangedTestImports;
  /** One per changed test's import that did not resolve; sorted by code point. */
  warnings: string[];
}

type Claim = { reason: MechanicalReason } | { test: true };

interface Placement {
  repoId: string;
  files: readonly FileDiff[];
  renames: ReadonlyMap<string, string>;
  pureRenames: ReadonlySet<string>;
  deletedOnly: ReadonlySet<string>;
  projectFiles: Readonly<Record<Side, ReadonlySet<string>>>;
  mechanical: Map<string, MechanicalChange>;
  tests: Map<string, Side>;
  placedHunks: DiffHunk[];
  placedFiles: number[];
}

function isPureRename(diff: FileDiff): boolean {
  return diff.status === FileDiffStatus.renamed && !diff.binary && diff.hunks.length === 0;
}

function claimOf(placement: Placement, path: string): Claim | undefined {
  if (placement.pureRenames.has(path)) {
    return { reason: MechanicalReason.renameOrMove };
  }

  const rule = wholeFileRule(path);

  if (rule === undefined) {
    return undefined;
  }

  return rule === FileRule.test ? { test: true } : { reason: rule };
}

const LINE_BY_LINE_REASONS: ReadonlySet<MechanicalReason> = new Set([
  MechanicalReason.formattingOnly,
  MechanicalReason.outsideDeclarations,
  MechanicalReason.notInProject,
]);

function addEntry(placement: Placement, path: string, claim: Claim): MechanicalChange | undefined {
  if ('test' in claim) {
    placement.tests.set(path, placement.deletedOnly.has(path) ? Side.base : Side.head);

    return undefined;
  }

  const key = `${path}\n${claim.reason}`;
  const existing = placement.mechanical.get(key);

  if (existing !== undefined) {
    return existing;
  }

  const oldFilePath = placement.renames.get(path);
  const entry: MechanicalChange = {
    repoId: placement.repoId,
    filePath: path,
    reason: claim.reason,
    ...(oldFilePath !== undefined ? { oldFilePath } : {}),
    ...(LINE_BY_LINE_REASONS.has(claim.reason) ? { hunks: [] } : {}),
  };

  placement.mechanical.set(key, entry);

  return entry;
}

function place(
  placement: Placement,
  path: string,
  routed: { hunks: readonly DiffHunk[]; reason: MechanicalReason },
): void {
  const entry = addEntry(placement, path, claimOf(placement, path) ?? { reason: routed.reason });

  entry?.hunks?.push(...routed.hunks);
  placement.placedHunks.push(...routed.hunks);
}

function compareHunks(left: DiffHunk, right: DiffHunk): number {
  return (
    left.newStart - right.newStart ||
    left.oldStart - right.oldStart ||
    left.newLines - right.newLines ||
    left.oldLines - right.oldLines
  );
}

function sortEntryHunks(entries: Iterable<MechanicalChange>): void {
  for (const entry of entries) {
    entry.hunks?.sort(compareHunks);
  }
}

function routeChanges(placement: Placement, changes: readonly SymbolChange[]): SymbolChange[] {
  const storyChanges: SymbolChange[] = [];

  for (const change of changes) {
    const path = change.symbol.filePath;
    const claim = claimOf(placement, path);

    if (claim === undefined) {
      storyChanges.push(change);
    } else {
      addEntry(placement, path, claim);
      placement.placedHunks.push(...change.hunks);
    }
  }

  return storyChanges;
}

function hunklessReason(placement: Placement, diff: FileDiff): MechanicalReason {
  const side = diff.status === FileDiffStatus.deleted ? Side.base : Side.head;
  const path = pathOf(diff);
  const inProject = !diff.binary && isScriptFile(path) && placement.projectFiles[side].has(path);

  return inProject ? MechanicalReason.outsideDeclarations : MechanicalReason.notInProject;
}

function placeFiles(placement: Placement): void {
  placement.files.forEach((diff, index) => {
    const path = pathOf(diff);

    if (diff.hunks.length === 0) {
      addEntry(
        placement,
        path,
        claimOf(placement, path) ?? { reason: hunklessReason(placement, diff) },
      );
      placement.placedFiles.push(index);
    }
  });
}

function deletedOnlyOf(files: readonly FileDiff[]): Set<string> {
  const live = new Set(
    files.filter((diff) => diff.status !== FileDiffStatus.deleted).map((diff) => diff.newPath),
  );

  return new Set(
    files
      .filter((diff) => diff.status === FileDiffStatus.deleted && !live.has(diff.oldPath))
      .map((diff) => diff.oldPath),
  );
}

function countOf(keys: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const key of keys) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return counts;
}

function breach(key: string, counts: { inDiff: number; placed: number }): Error {
  return new Error(
    `bucketMechanical: ${describeLineKey(key)} is in the diff ${String(counts.inDiff)} times and placed ${String(counts.placed)} times, not once each (pipeline bug)`,
  );
}

function checkConservation(placement: Placement, storyChanges: readonly SymbolChange[]): void {
  const expected = countOf(lineKeys(placement.files.flatMap((diff) => diff.hunks)));
  const placed = countOf(
    lineKeys([...storyChanges.flatMap((change) => change.hunks), ...placement.placedHunks]),
  );
  const breaches = [...expected.keys(), ...placed.keys()]
    .filter((key) => expected.get(key) !== 1 || placed.get(key) !== 1)
    .sort(compareCodePoints);
  const [first] = breaches;

  if (first !== undefined) {
    throw breach(first, { inDiff: expected.get(first) ?? 0, placed: placed.get(first) ?? 0 });
  }

  const placedFiles = countOf(placement.placedFiles.map(String));

  placement.files.forEach((diff, index) => {
    const times = placedFiles.get(String(index)) ?? 0;

    if (diff.hunks.length === 0 && times !== 1) {
      throw new Error(
        `bucketMechanical: ${pathOf(diff)}: a file with no hunks is placed ${String(times)} times, not once (pipeline bug)`,
      );
    }
  });
}

type Attachment = Pick<BucketMechanicalResult, 'testChanges' | 'changedTests' | 'warnings'>;

function noAttachment(): Attachment {
  return { testChanges: [], changedTests: { imported: [], unresolved: [] }, warnings: [] };
}

function unresolvedWarning(filePath: string, specifier: string): string {
  return `test \`${filePath}\`: import \`${specifier}\` did not resolve, so it may be linked to fewer changes`;
}

function attachTests(
  placement: Placement,
  projects: LoadedProjects,
  storyChanges: readonly SymbolChange[],
): Attachment {
  const sides = {
    [Side.base]: new TargetSide(projects.base, headPaths(placement.files)),
    [Side.head]: new TargetSide(projects.head, (path) => path),
  };
  const { repoId } = placement;
  const tests = [...placement.tests].sort(([left], [right]) => compareCodePoints(left, right));
  const attachment = noAttachment();

  for (const [filePath, side] of tests) {
    const imported = importedSymbols(sides[side], filePath, repoId);
    const exercised = storyChanges
      .map((change) => change.symbol)
      .filter((symbol) => imported.symbols.some((target) => isUnder(symbol, target)));

    attachment.testChanges.push(
      ...(exercised.length === 0
        ? [{ attached: false as const, repoId, filePath }]
        : exercised.map((exercisesSymbol) => ({
            attached: true as const,
            repoId,
            filePath,
            exercisesSymbol,
          }))),
    );
    attachment.warnings.push(
      ...imported.unresolved.map((specifier) => unresolvedWarning(filePath, specifier)),
    );

    if (side === Side.head) {
      const { reached } = imported;

      attachment.changedTests.imported.push(...reached.symbols);
      attachment.changedTests.unresolved.push(
        ...reached.unresolved.map((specifier) => ({ repoId, filePath, specifier })),
      );
    }
  }

  return attachment;
}

const FIELD_SEPARATOR = '\u0000';

function testKey(entry: TestChange): string {
  const symbol = entry.attached ? symbolIdToKey(entry.exercisesSymbol) : '';

  return [entry.repoId, entry.filePath, symbol].join(FIELD_SEPARATOR);
}

function unresolvedKey({ repoId, filePath, specifier }: UnresolvedTestImport): string {
  return [repoId, filePath, specifier].join(FIELD_SEPARATOR);
}

function mechanicalKey(entry: MechanicalChange): string {
  return [entry.repoId, entry.filePath, entry.reason, entry.oldFilePath ?? ''].join(
    FIELD_SEPARATOR,
  );
}

function sortedUnique<Entry>(entries: readonly Entry[], keyOf: (entry: Entry) => string): Entry[] {
  return [...new Map(entries.map((entry) => [keyOf(entry), entry])).entries()]
    .sort(([left], [right]) => compareCodePoints(left, right))
    .map(([, entry]) => entry);
}

/**
 * Sorts every changed file and hunk into the stories, `mechanicalChanges`
 * or `testChanges`, before the graph is built; the rules are in
 * DECISIONS.md, "Mechanical and test buckets". Throws, as a pipeline bug,
 * when a changed line or a file with no hunks is not placed exactly once.
 */
export function bucketMechanical(options: BucketMechanicalOptions): BucketMechanicalResult {
  const { repoId, files, projects } = options;
  const placement: Placement = {
    repoId,
    files,
    renames: oldPaths(renamedPaths(files)),
    pureRenames: new Set(files.filter(isPureRename).map((diff) => diff.newPath)),
    deletedOnly: deletedOnlyOf(files),
    projectFiles: {
      [Side.base]: new Set(projects.base.projectFiles),
      [Side.head]: new Set(projects.head.projectFiles),
    },
    mechanical: new Map(),
    tests: new Map(),
    placedHunks: [],
    placedFiles: [],
  };

  placeFiles(placement);

  const storyChanges = routeChanges(placement, options.changes);

  for (const change of options.formattingOnly) {
    place(placement, change.symbol.filePath, {
      hunks: change.hunks,
      reason: MechanicalReason.formattingOnly,
    });
  }

  for (const { hunk, reason } of options.unattributedHunks) {
    place(placement, hunk.filePath, { hunks: [hunk], reason });
  }

  checkConservation(placement, storyChanges);
  sortEntryHunks(placement.mechanical.values());

  const { testChanges, changedTests, warnings } =
    placement.tests.size === 0 ? noAttachment() : attachTests(placement, projects, storyChanges);

  return {
    storyChanges,
    mechanicalChanges: sortedUnique([...placement.mechanical.values()], mechanicalKey),
    testChanges: sortedUnique(testChanges, testKey),
    changedTests: {
      imported: sortedUnique(changedTests.imported, symbolIdToKey),
      unresolved: sortedUnique(changedTests.unresolved, unresolvedKey),
    },
    warnings: [...warnings].sort(compareCodePoints),
  };
}
