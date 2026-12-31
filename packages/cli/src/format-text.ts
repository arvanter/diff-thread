import {
  EdgeKind,
  StoryStepType,
  changedLineNumbers,
  type Edge,
  type MechanicalChange,
  type Story,
  type SymbolChange,
  type SymbolId,
  type TestChange,
  type Walkthrough,
} from '@diffthread/core';
import { changeLine, contextLines, storyLines } from './format-steps.js';
import { lineRanges } from './line-ranges.js';
import { printable } from './printable.js';

function section(heading: string, lines: readonly string[], count: number): string[] {
  return count === 0 ? [`${heading}: none`] : [`${heading} (${String(count)})`, ...lines];
}

function headerLines(walkthrough: Walkthrough): string[] {
  const { metadata } = walkthrough;

  return [
    `DiffThread walkthrough of ${walkthrough.repos.map((repo) => repo.id).join(', ')}`,
    `Base: ${metadata.baseRef} (merge-base ${metadata.baseCommit})`,
    `Head: ${metadata.headRef} (${metadata.headCommit})`,
    `Tsconfig: ${metadata.project}`,
  ];
}

function changesFile({ symbol, hunks }: SymbolChange, entry: MechanicalChange): boolean {
  const places = hunks.length === 0 ? [symbol] : hunks;

  return places.some((place) => place.repoId === entry.repoId && place.filePath === entry.filePath);
}

function storiesTouching(stories: readonly Story[], entry: MechanicalChange): number[] {
  return stories.flatMap((story, index) =>
    story.steps.some(
      (step) => step.type === StoryStepType.full && changesFile(step.step.symbolChange, entry),
    )
      ? [index + 1]
      : [],
  );
}

function lineWord(lines: readonly number[]): string {
  return new Set(lines).size === 1 ? 'line' : 'lines';
}

function entryLines(entry: MechanicalChange): string {
  const numbers = (entry.hunks ?? []).map(changedLineNumbers);
  const head = numbers.flatMap((side) => side.head);
  const base = numbers.flatMap((side) => side.base);
  const parts = [
    ...(head.length > 0 ? [`${lineWord(head)} ${lineRanges(head)}`] : []),
    ...(base.length > 0 ? [`old ${lineWord(base)} ${lineRanges(base)}`] : []),
  ];

  return parts.length > 0 ? ` ${parts.join('; ')}` : '';
}

function mechanicalLine(entry: MechanicalChange, stories: readonly Story[]): string {
  const from = entry.oldFilePath === undefined ? '' : `, from ${entry.oldFilePath}`;
  const touching = storiesTouching(stories, entry);
  const rest =
    touching.length === 0 ? '' : ` (the rest of this file is in story ${touching.join(', ')})`;

  return `  ${entry.filePath}${entryLines(entry)}: ${entry.reason}${from}${rest}`;
}

interface TestGroup {
  repoId: string;
  filePath: string;
  exercises: SymbolId[];
}

function testGroups(tests: readonly TestChange[]): TestGroup[] {
  const groups: TestGroup[] = [];

  for (const test of tests) {
    let group = groups.find(
      (candidate) => candidate.repoId === test.repoId && candidate.filePath === test.filePath,
    );

    if (group === undefined) {
      group = { repoId: test.repoId, filePath: test.filePath, exercises: [] };
      groups.push(group);
    }

    if (test.attached) {
      group.exercises.push(test.exercisesSymbol);
    }
  }

  return groups;
}

function testLine(group: TestGroup): string {
  const exercised =
    group.exercises.length === 0
      ? 'no changed code'
      : group.exercises.map((symbol) => `${symbol.qualifiedName} (${symbol.filePath})`).join(', ');

  return `  ${group.filePath} tests ${exercised}`;
}

function verb(kind: EdgeKind): string {
  switch (kind) {
    case EdgeKind.call:
      return 'calls';
    case EdgeKind.reference:
      return 'references';
    case EdgeKind.typeUsage:
      return 'references type';
  }
}

function unresolvedLines(edges: readonly Edge[]): string[] {
  return edges.flatMap((edge) =>
    edge.resolved
      ? []
      : [
          `  ${edge.from.qualifiedName} (${edge.from.filePath}) ${verb(edge.kind)} ${edge.toHint}: ${edge.reason}`,
        ],
  );
}

function sections(walkthrough: Walkthrough): string[][] {
  const { stories, mechanicalChanges, unclassifiedChanges } = walkthrough;
  const tests = testGroups(walkthrough.testChanges);
  const unresolved = unresolvedLines(walkthrough.unresolvedEdges);
  const warnings = walkthrough.metadata.warnings;

  return [
    section(
      'Stories',
      storyLines(stories, contextLines(walkthrough.context.symbols)),
      stories.length,
    ),
    section(
      'Mechanical changes',
      mechanicalChanges.map((entry) => mechanicalLine(entry, stories)),
      mechanicalChanges.length,
    ),
    section('Test changes', tests.map(testLine), tests.length),
    section('Unresolved references', unresolved, unresolved.length),
    section(
      'Warnings',
      warnings.map((warning) => `  ${warning}`),
      warnings.length,
    ),
    ...(unclassifiedChanges.length === 0
      ? []
      : [
          [
            `Unclassified changes (${String(unclassifiedChanges.length)}): a pipeline bug, please report it`,
            ...unclassifiedChanges.map((change) => `  ${changeLine(change)}`),
          ],
        ]),
  ];
}

export function formatAsText(walkthrough: Walkthrough): string {
  const blocks = [headerLines(walkthrough), ...sections(walkthrough)];

  return `${blocks.map((block) => block.map(printable).join('\n')).join('\n\n')}\n`;
}
