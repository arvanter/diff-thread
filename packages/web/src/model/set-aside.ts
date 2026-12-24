import { MechanicalReason, type ReviewPackage, type Walkthrough } from '@diffthread/core/types';
import { countChangedLines, type ChangedLines } from './changed-lines.js';
import { codeRefs, type CodeRef } from './code-refs.js';
import { lookupBy, uniqueBy } from './collections.js';
import { fileKey, type RepoFile } from './repo-files.js';
import { countLinesNotIn, setAsideFiles, type SetAsideFiles } from './set-aside-files.js';
import type { Piece, ReviewStory } from './stories.js';

/** In the page's order. `unnamed` is for changed lines that only the review package holds. */
export const SetAsideKind = {
  unnamed: 'unnamed',
  tests: 'tests',
  outsideDeclarations: MechanicalReason.outsideDeclarations,
  formattingOnly: MechanicalReason.formattingOnly,
  renameOrMove: MechanicalReason.renameOrMove,
  config: MechanicalReason.config,
  lockfile: MechanicalReason.lockfile,
  generated: MechanicalReason.generated,
  notInProject: MechanicalReason.notInProject,
} as const satisfies Record<keyof typeof MechanicalReason | 'unnamed' | 'tests', string>;

export type SetAsideKind = (typeof SetAsideKind)[keyof typeof SetAsideKind];

const KINDS_WITH_CODE: readonly SetAsideKind[] = [
  SetAsideKind.unnamed,
  SetAsideKind.tests,
  SetAsideKind.outsideDeclarations,
  SetAsideKind.generated,
];

const CODE_FILE = /\.(?:[cm]?[jt]sx?|html?|css|s[ac]ss|less|vue|svelte)$/i;

export interface SetAsideEntry {
  filePath: string;
  oldFilePath?: string;
  /** Absent when they can't be counted: the file is binary, too large or not UTF-8. */
  lines?: ChangedLines;
  /** The changed code a test file tests; absent for any other file. */
  tests?: CodeRef[];
  /** The stories that show other lines of the file. */
  storyNumbers: number[];
}

export interface SetAsideGroup {
  kind: SetAsideKind;
  entries: SetAsideEntry[];
}

interface Context {
  reviewPackage: ReviewPackage;
  stories: readonly ReviewStory[];
  files: SetAsideFiles;
  storiesAt: (file: RepoFile) => number[];
}

interface CountedFile extends RepoFile {
  oldFilePath?: string | undefined;
  lines: ChangedLines | undefined;
}

function filesOf({ change: { hunks, symbol } }: Piece): readonly RepoFile[] {
  return hunks.length === 0 ? [symbol] : hunks;
}

function storyLookup(stories: readonly ReviewStory[]): (file: RepoFile) => number[] {
  const pieces = stories.flatMap((story) => story.pieces);
  const places = pieces.flatMap((piece) =>
    filesOf(piece).map((file) => ({ key: fileKey(file), storyNumber: piece.storyNumber })),
  );
  const placesAt = lookupBy(places, ({ key }) => key);

  return (file) =>
    uniqueBy(placesAt(fileKey(file)), ({ storyNumber }) => storyNumber).map(
      ({ storyNumber }) => storyNumber,
    );
}

function entryOf(file: CountedFile, { files, storiesAt }: Context): SetAsideEntry {
  const { filePath, lines, oldFilePath = files.oldPathOf(file) } = file;

  return {
    filePath,
    ...(oldFilePath === undefined ? {} : { oldFilePath }),
    ...(lines === undefined ? {} : { lines }),
    storyNumbers: storiesAt(file),
  };
}

/** The group of a file's lines that no story and no other group shows. */
export function groupOfRest({
  mechanicalChanges,
  testChanges,
}: Walkthrough): (file: RepoFile) => SetAsideKind {
  const wholeFiles = mechanicalChanges.filter(({ hunks = [] }) => hunks.length === 0);
  const kinds = new Map<string, SetAsideKind>([
    ...testChanges.map((file) => [fileKey(file), SetAsideKind.tests] as const),
    ...wholeFiles.map((change) => [fileKey(change), change.reason] as const),
  ]);

  return (file) => kinds.get(fileKey(file)) ?? SetAsideKind.unnamed;
}

function unnamedEntries(context: Context): SetAsideEntry[] {
  const { setAside, walkthrough } = context.reviewPackage;
  const groupOf = groupOfRest(walkthrough);
  const pieces = context.stories.flatMap((story) => story.pieces);
  const countRest = countLinesNotIn([
    ...pieces.flatMap(({ change }) => change.hunks),
    ...walkthrough.mechanicalChanges.flatMap(({ hunks }) => hunks ?? []),
  ]);

  return setAside
    .filter((file) => groupOf(file) === SetAsideKind.unnamed)
    .map((file) => entryOf({ ...file, lines: countRest(file) }, context));
}

function testEntries(context: Context): SetAsideEntry[] {
  const { walkthrough } = context.reviewPackage;
  const { testChanges } = walkthrough;
  const refTo = codeRefs(context.stories, walkthrough);
  const testsIn = lookupBy(testChanges, fileKey);

  return uniqueBy(testChanges, fileKey).map((file) => ({
    ...entryOf({ ...file, lines: context.files.linesOf(file) }, context),
    tests: testsIn(fileKey(file)).flatMap((test) =>
      test.attached ? [refTo(test.exercisesSymbol)] : [],
    ),
  }));
}

function mechanicalEntries(reason: MechanicalReason, context: Context): SetAsideEntry[] {
  return context.reviewPackage.walkthrough.mechanicalChanges
    .filter((change) => change.reason === reason)
    .map((change) => {
      const { hunks = [] } = change;
      const lines = hunks.length === 0 ? context.files.linesOf(change) : countChangedLines(hunks);

      return entryOf({ ...change, lines }, context);
    });
}

function entriesOf(kind: SetAsideKind, context: Context): SetAsideEntry[] {
  switch (kind) {
    case SetAsideKind.unnamed:
      return unnamedEntries(context);
    case SetAsideKind.tests:
      return testEntries(context);
    default:
      return mechanicalEntries(kind, context);
  }
}

export function setAsideGroups(
  reviewPackage: ReviewPackage,
  stories: readonly ReviewStory[],
): SetAsideGroup[] {
  const context = {
    reviewPackage,
    stories,
    files: setAsideFiles(reviewPackage.setAside),
    storiesAt: storyLookup(stories),
  };

  return Object.values(SetAsideKind)
    .map((kind) => ({ kind, entries: entriesOf(kind, context) }))
    .filter(({ entries }) => entries.length > 0);
}

export function countSetAsideFiles(groups: readonly SetAsideGroup[]): number {
  return new Set(groups.flatMap(({ entries }) => entries.map(({ filePath }) => filePath))).size;
}

function entriesIn(groups: readonly SetAsideGroup[], kind: SetAsideKind): SetAsideEntry[] {
  return groups.find((group) => group.kind === kind)?.entries ?? [];
}

export function countUnnamedFiles(groups: readonly SetAsideGroup[]): number {
  return entriesIn(groups, SetAsideKind.unnamed).length;
}

export function countCodeNotInProject(groups: readonly SetAsideGroup[]): number {
  return entriesIn(groups, SetAsideKind.notInProject).filter(({ filePath }) =>
    CODE_FILE.test(filePath),
  ).length;
}

export function hasChangedCode(groups: readonly SetAsideGroup[]): boolean {
  return (
    countCodeNotInProject(groups) > 0 || groups.some(({ kind }) => KINDS_WITH_CODE.includes(kind))
  );
}
