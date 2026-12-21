import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  FileDiffStatus,
  StoryStepType,
  analyze,
  changedLineNumbers,
  parseDiff,
  type DiffHunk,
  type FileDiff,
  type SymbolChange,
  type VcsAdapter,
  type Walkthrough,
} from '@diffthread/core';
import * as git from '@diffthread/vcs-git';
import {
  buildFixtureRepo,
  type FixtureRepoOptions,
} from '../../core/test/helpers/build-fixture-repo.js';
import { formatAsJson } from '../src/format-json.js';
import { formatAsText } from '../src/format-text.js';

const FIXTURES_ROOT = fileURLToPath(new URL('../../../fixtures/', import.meta.url));
const FIXTURE_TIMEOUT = 120_000;

interface FixtureCase {
  repo?: FixtureRepoOptions;
  project?: string;
}

const INSTALLED: FixtureRepoOptions = { installed: 'installed' };

const FIXTURES: readonly (readonly [string, FixtureCase])[] = [
  ['angular-component', { repo: INSTALLED }],
  ['angular-templates', { repo: INSTALLED }],
  ['anonymous-callback', {}],
  ['blank-lines', {}],
  ['broken-import', { repo: INSTALLED }],
  ['chain-through-unchanged', {}],
  ['changed-interface', {}],
  ['cycle', {}],
  ['dependency-injection', {}],
  ['dynamic-access', {}],
  ['file-lifecycle', {}],
  ['formatting-only', {}],
  ['inherited-constructor', {}],
  ['mechanical-only', {}],
  ['module-wiring', {}],
  ['moved-caller', {}],
  ['moved-target', {}],
  ['no-changed-line', {}],
  [
    'package-import',
    { repo: { installed: 'installed', links: { '@acme/shared': 'packages/shared' } } },
  ],
  ['project-flag', { project: 'apps/web/tsconfig.app.json' }],
  ['property-reads', {}],
  ['shared-helper', {}],
  ['signature-change', {}],
  ['simple-call-chain', {}],
  ['symbol-shapes', {}],
  ['test-attachment', {}],
  ['union-order', {}],
];

function byCodePoint(left: string, right: string): number {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}

function fixtureDirectories(): string[] {
  return readdirSync(FIXTURES_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort(byCodePoint);
}

function readmeFixtures(): string[] {
  const readme = readFileSync(`${FIXTURES_ROOT}README.md`, 'utf8');

  return [...readme.matchAll(/^\| `([^`]+)` \|/gmu)]
    .map((match) => match[1] ?? '')
    .sort(byCodePoint);
}

interface Run {
  walkthrough: Walkthrough;
  rawDiff: string;
}

async function analyzeTwice(name: string, fixture: FixtureCase): Promise<[Run, Run, string[]]> {
  const repo = await buildFixtureRepo(`${FIXTURES_ROOT}${name}`, fixture.repo ?? {});

  const runOnce = async (): Promise<Run> => {
    let rawDiff = '';
    const vcs: VcsAdapter = {
      resolveRevisions: git.resolveRevisions,
      getUnifiedDiff: async (revisions, signal) => {
        rawDiff = await git.getUnifiedDiff(revisions, signal);

        return rawDiff;
      },
    };
    const walkthrough = await analyze({
      vcs,
      repoRoot: repo.repoRoot,
      baseRef: repo.baseRef,
      headRef: repo.headRef,
      ...(fixture.project !== undefined ? { project: fixture.project } : {}),
    });

    return { walkthrough, rawDiff };
  };

  try {
    const roots = [repo.repoRoot, realpathSync.native(repo.repoRoot)];

    return [await runOnce(), await runOnce(), roots];
  } finally {
    await repo.cleanup();
  }
}

function lineKeys(hunks: readonly DiffHunk[]): string[] {
  return hunks.flatMap((hunk) => {
    const { base, head } = changedLineNumbers(hunk);

    return [
      ...base.map((line) => `${hunk.filePath}|base|${String(line)}`),
      ...head.map((line) => `${hunk.filePath}|head|${String(line)}`),
    ];
  });
}

function wholeFileNames(walkthrough: Walkthrough): string[] {
  const testFiles = new Set(walkthrough.testChanges.map((entry) => entry.filePath));

  return [
    ...walkthrough.mechanicalChanges
      .filter((entry) => !('hunks' in entry))
      .map((entry) => entry.filePath),
    ...testFiles,
  ];
}

function placedLineKeys(walkthrough: Walkthrough, diffHunks: readonly DiffHunk[]): string[] {
  const stepHunks = walkthrough.stories.flatMap((story) =>
    story.steps.flatMap((step) =>
      step.type === StoryStepType.full ? step.step.symbolChange.hunks : [],
    ),
  );
  const entryHunks = walkthrough.mechanicalChanges.flatMap((entry) => entry.hunks ?? []);
  const wholeFileHunks = wholeFileNames(walkthrough).flatMap((path) =>
    diffHunks.filter((hunk) => hunk.filePath === path),
  );

  return lineKeys([...stepHunks, ...entryHunks, ...wholeFileHunks]);
}

function diffFiles(run: Run): FileDiff[] {
  return parseDiff({ repoId: run.walkthrough.repos[0]?.id ?? '', rawDiff: run.rawDiff });
}

function changedLineCount(hunks: readonly DiffHunk[]): number {
  return hunks
    .flatMap((hunk) => hunk.lines)
    .filter((line) => line.startsWith('+') || line.startsWith('-')).length;
}

function linesNotPlacedOnce(run: Run): string[] {
  const diffHunks = diffFiles(run).flatMap((file) => file.hunks);
  const counts = new Map<string, number>();

  for (const key of placedLineKeys(run.walkthrough, diffHunks)) {
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const expected = new Set(lineKeys(diffHunks));

  expect(expected.size).toBe(changedLineCount(diffHunks));

  const wrong = [...expected].filter((key) => counts.get(key) !== 1);
  const extra = [...counts.keys()].filter((key) => !expected.has(key));

  return [...wrong, ...extra].sort(byCodePoint);
}

function symbolChanges(walkthrough: Walkthrough): SymbolChange[] {
  return [
    ...walkthrough.stories.flatMap((story) =>
      story.steps.flatMap((step) =>
        step.type === StoryStepType.full ? [step.step.symbolChange] : [],
      ),
    ),
    ...walkthrough.unclassifiedChanges,
  ];
}

function changesPlacedWrongly(walkthrough: Walkthrough): string[] {
  return symbolChanges(walkthrough)
    .filter((change) => (change.hunks.length === 0) !== (change.line !== undefined))
    .map((change) => `${change.symbol.filePath}#${change.symbol.qualifiedName}`);
}

function hasCode(line: string): boolean {
  return /\S/u.test(line.slice(1));
}

function piecesWithoutCode(walkthrough: Walkthrough): string[] {
  const steps = walkthrough.stories.flatMap((story) =>
    story.steps.flatMap((step) =>
      step.type === StoryStepType.full
        ? [
            {
              name: step.step.symbolChange.symbol.qualifiedName,
              hunks: step.step.symbolChange.hunks,
            },
          ]
        : [],
    ),
  );
  const entries = walkthrough.mechanicalChanges.map((entry) => ({
    name: entry.reason,
    hunks: entry.hunks ?? [],
  }));

  return [...steps, ...entries].flatMap(({ name, hunks }) =>
    hunks
      .filter((hunk) => !hunk.lines.some(hasCode))
      .map(
        (hunk) =>
          `${name} ${hunk.filePath} old ${String(hunk.oldStart)} new ${String(hunk.newStart)}`,
      ),
  );
}

function pathOf(file: FileDiff): string {
  return file.status === FileDiffStatus.deleted ? file.oldPath : file.newPath;
}

function hunklessFilesNotNamedOnce(run: Run): string[] {
  const names = [
    ...run.walkthrough.mechanicalChanges.map((entry) => entry.filePath),
    ...new Set(run.walkthrough.testChanges.map((entry) => entry.filePath)),
  ];

  return diffFiles(run)
    .filter((file) => file.hunks.length === 0)
    .map(pathOf)
    .filter((path) => names.filter((name) => name === path).length !== 1);
}

function entriesOutsideDiff(run: Run): string[] {
  const paths = new Set(diffFiles(run).map(pathOf));

  return [
    ...run.walkthrough.mechanicalChanges.map((entry) => entry.filePath),
    ...run.walkthrough.testChanges.map((entry) => entry.filePath),
  ].filter((path) => !paths.has(path));
}

function leakedPaths(output: string, roots: readonly string[]): string[] {
  const forms = roots.flatMap((root) => [
    root,
    root.replaceAll('\\', '/'),
    JSON.stringify(root).slice(1, -1),
  ]);

  return [
    ...forms.filter((form) => output.includes(form)),
    ...(/\b[A-Za-z]:[\\/]/u.test(output) ? ['a drive-letter path'] : []),
    ...(output.includes('/tmp/') ? ['/tmp/'] : []),
  ];
}

describe('fixture walkthroughs', () => {
  it('covers every fixture folder and every fixture the README lists', () => {
    const tested = FIXTURES.map(([name]) => name);

    expect(tested).toEqual([...tested].sort(byCodePoint));
    expect(fixtureDirectories()).toEqual(tested);
    expect(readmeFixtures()).toEqual(tested);
  });

  describe.each(FIXTURES)('%s', (name, fixture) => {
    it(
      'gives the same JSON and text on two runs, matching the committed snapshots, with every changed line in one place and shown with code',
      async () => {
        const [first, second, roots] = await analyzeTwice(name, fixture);
        const json = formatAsJson(first.walkthrough);
        const text = formatAsText(first.walkthrough);

        expect(formatAsJson(second.walkthrough)).toBe(json);
        expect(formatAsText(second.walkthrough)).toBe(text);
        expect(piecesWithoutCode(first.walkthrough)).toEqual([]);

        await expect(json).toMatchFileSnapshot(`${FIXTURES_ROOT}${name}/walkthrough.json`);
        await expect(text).toMatchFileSnapshot(`${FIXTURES_ROOT}${name}/walkthrough.txt`);

        expect(leakedPaths(json, roots)).toEqual([]);
        expect(leakedPaths(text, roots)).toEqual([]);

        expect(first.walkthrough.unclassifiedChanges).toEqual([]);
        expect(changesPlacedWrongly(first.walkthrough)).toEqual([]);
        expect(first.rawDiff).not.toBe('');
        expect(linesNotPlacedOnce(first)).toEqual([]);
        expect(hunklessFilesNotNamedOnce(first)).toEqual([]);
        expect(entriesOutsideDiff(first)).toEqual([]);

        expect(text).not.toContain('\r');
        expect(text).not.toContain('\u001b');
      },
      FIXTURE_TIMEOUT,
    );
  });
});
