import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { describe, expect, it } from 'vitest';
import {
  EdgeKind,
  FileDiffStatus,
  Side,
  StoryStepType,
  SymbolKind,
  analyze,
  changedLineNumbers,
  parseDiff,
  type DiffHunk,
  type Edge,
  type EdgeUse,
  type FileDiff,
  type SourcePosition,
  type SymbolChange,
  type SymbolId,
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
  ['react-components', { repo: INSTALLED }],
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

function listedEdges(walkthrough: Walkthrough): Edge[] {
  return [
    ...walkthrough.stories.flatMap((story) =>
      story.steps.flatMap((step) =>
        step.type === StoryStepType.full ? [...step.step.incoming, ...step.step.outgoing] : [],
      ),
    ),
    ...walkthrough.context.edges,
    ...walkthrough.unresolvedEdges,
  ];
}

function edgeName(edge: Edge): string {
  const from = `${edge.from.filePath}#${edge.from.qualifiedName}`;

  return edge.resolved
    ? `${from} ${edge.kind} ${edge.to.filePath}#${edge.to.qualifiedName}`
    : `${from} ${edge.kind} ? ${edge.toHint}`;
}

function comparePositions(left: SourcePosition, right: SourcePosition): number {
  return left.line - right.line || left.column - right.column;
}

function compareFiles(left: EdgeUse, right: EdgeUse): number {
  const [leftFile, rightFile] = [left.filePath ?? '', right.filePath ?? ''];

  return Number(leftFile > rightFile) - Number(leftFile < rightFile);
}

function compareUses(left: EdgeUse, right: EdgeUse): number {
  return (
    compareFiles(left, right) ||
    comparePositions(left.start, right.start) ||
    comparePositions(left.end, right.end) ||
    Number(left.exact === false) - Number(right.exact === false)
  );
}

function usesBreakingOrder(uses: readonly EdgeUse[]): string[] {
  return uses.flatMap((use, index) => {
    const previous = uses[index - 1];

    return [
      ...(comparePositions(use.start, use.end) < 0
        ? []
        : ['a use that does not end after it starts']),
      ...(previous === undefined || compareUses(previous, use) < 0
        ? []
        : ['uses that do not strictly increase']),
    ];
  });
}

const RESOURCE_NAMES = [`<${SymbolKind.template}>`, `<${SymbolKind.styles}>`];

function isResource(symbol: SymbolId): boolean {
  return RESOURCE_NAMES.some(
    (resource) =>
      symbol.qualifiedName === resource || symbol.qualifiedName.endsWith(`.${resource}`),
  );
}

function isOwnTemplate(symbol: SymbolId): boolean {
  return symbol.qualifiedName.endsWith(`.<${SymbolKind.template}>`);
}

function isSharedBackLink(edge: Edge): boolean {
  return (
    edge.resolved &&
    edge.kind === EdgeKind.reference &&
    RESOURCE_NAMES.includes(edge.from.qualifiedName) &&
    !edge.to.qualifiedName.includes('.')
  );
}

const EXACT_VALUES: readonly unknown[] = [undefined, false];

function exactOf(use: EdgeUse): unknown {
  return use.exact;
}

function usesBreakingShape(edge: Edge, uses: readonly EdgeUse[]): string[] {
  return [
    ...(uses.length === 0 && !isSharedBackLink(edge) ? ['no use'] : []),
    ...(uses.length > 0 && isSharedBackLink(edge) ? ['a use on a shared file’s back-link'] : []),
    ...(new Set(uses.map((use) => use.side)).size > 1 ? ['uses on both sides'] : []),
    ...(new Set(uses.map((use) => use.filePath)).size > 1 && !isOwnTemplate(edge.from)
      ? ['uses in more than one file']
      : []),
    ...(uses.some((use) => use.filePath === edge.from.filePath)
      ? ['a filePath that is from’s']
      : []),
    ...(uses.some((use) => !EXACT_VALUES.includes(exactOf(use)))
      ? ['an exact that is not false']
      : []),
  ];
}

function edgeUsesBreakingRules(walkthrough: Walkthrough): string[] {
  const listed = listedEdges(walkthrough);

  return walkthrough.edgeUses.flatMap(({ edge, uses }, index) => {
    const name = edgeName(edge);
    const problems = [
      ...(listed.some((other) => isDeepStrictEqual(other, edge)) ? [] : ['not listed elsewhere']),
      ...(walkthrough.edgeUses.slice(0, index).some((other) => isDeepStrictEqual(other.edge, edge))
        ? ['listed twice']
        : []),
      ...usesBreakingShape(edge, uses),
      ...usesBreakingOrder(uses),
    ];

    return problems.map((problem) => `${name}: ${problem}`);
  });
}

function targetName(to: SymbolId): string {
  const segments = to.qualifiedName.split('.');
  const last = segments.at(-1) ?? '';

  return last === 'constructor' ? (segments.at(-2) ?? last) : last;
}

function textOf(lines: readonly string[], use: EdgeUse): string {
  const { start, end } = use;
  const first = lines[start.line - 1] ?? '';

  if (start.line === end.line) {
    return first.slice(start.column, end.column);
  }

  return [
    first.slice(start.column),
    ...lines.slice(start.line, end.line - 1),
    (lines[end.line - 1] ?? '').slice(0, end.column),
  ].join('\n');
}

const IDENTIFIER_CHAR = /[\p{ID_Continue}$]/u;

function namesWhole(text: string, name: string): boolean {
  for (let at = text.indexOf(name); at !== -1; at = text.indexOf(name, at + 1)) {
    const before = text[at - 1] ?? '';
    const after = text[at + name.length] ?? '';

    if (!IDENTIFIER_CHAR.test(before) && !IDENTIFIER_CHAR.test(after)) {
      return true;
    }
  }

  return false;
}

function basePathOf(walkthrough: Walkthrough, from: SymbolId): string {
  const entries = [
    ...symbolChanges(walkthrough).map((change) => ({
      repoId: change.symbol.repoId,
      filePath: change.symbol.filePath,
      oldFilePath: change.oldFilePath,
    })),
    ...walkthrough.mechanicalChanges,
  ];
  const renamed = entries.find(
    (entry) =>
      entry.repoId === from.repoId &&
      entry.filePath === from.filePath &&
      entry.oldFilePath !== undefined,
  );

  return renamed?.oldFilePath ?? from.filePath;
}

function isAfterExtends(lines: readonly string[], use: EdgeUse): boolean {
  return (lines[use.start.line - 1] ?? '').slice(0, use.start.column).trimEnd().endsWith('extends');
}

function namesTarget(to: SymbolId, text: string, afterExtends: boolean): boolean {
  const isConstructor = to.qualifiedName.endsWith('.constructor');

  return namesWhole(text, targetName(to)) || (isConstructor && (text === 'super' || afterExtends));
}

const QUOTES = ["'", '"', '`'];

function isWholeLiteral(text: string): boolean {
  const quote = text[0] ?? '';

  return (
    QUOTES.includes(quote) &&
    ((text.length > 1 && text.endsWith(quote)) || !text.slice(1).includes(quote))
  );
}

function isWholeFile(lines: readonly string[], use: EdgeUse): boolean {
  return (
    use.start.line === 1 &&
    use.start.column === 0 &&
    use.end.line === lines.length &&
    use.end.column === (lines.at(-1) ?? '').length
  );
}

interface UseInCode {
  edge: Edge;
  use: EdgeUse;
  lines: readonly string[];
}

function useProblem({ edge, use, lines }: UseInCode): string | undefined {
  const text = textOf(lines, use);

  if (use.exact === false) {
    return isWholeLiteral(text) || isWholeFile(lines, use) ? undefined : 'not the whole template';
  }

  if (!edge.resolved) {
    return edge.toHint.includes(text) ? undefined : 'not in its hint';
  }

  if (isResource(edge.to)) {
    return isWholeLiteral(text) ? undefined : 'not a whole string literal';
  }

  return namesTarget(edge.to, text, isAfterExtends(lines, use))
    ? undefined
    : 'does not name its target';
}

function usePath(walkthrough: Walkthrough, edge: Edge, use: EdgeUse): string {
  if (use.filePath !== undefined) {
    return use.filePath;
  }

  return use.side === Side.head ? edge.from.filePath : basePathOf(walkthrough, edge.from);
}

function usesNotMatchingCode(name: string, walkthrough: Walkthrough): string[] {
  return walkthrough.edgeUses.flatMap(({ edge, uses }) =>
    uses.flatMap((use) => {
      const path = usePath(walkthrough, edge, use);
      const lines = readFileSync(`${FIXTURES_ROOT}${name}/${use.side}/${path}`, 'utf8').split('\n');
      const problem = useProblem({ edge, use, lines });

      return problem === undefined
        ? []
        : [`${edgeName(edge)}: ${use.side} ${JSON.stringify(textOf(lines, use))} ${problem}`];
    }),
  );
}

function edgesWithoutEntry(walkthrough: Walkthrough): string[] {
  const missing = listedEdges(walkthrough).filter(
    (edge) => !walkthrough.edgeUses.some((entry) => isDeepStrictEqual(entry.edge, edge)),
  );

  return [...new Set(missing.map(edgeName))];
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

        const parsed = JSON.parse(json) as Walkthrough;

        expect(edgeUsesBreakingRules(parsed)).toEqual([]);
        expect(edgesWithoutEntry(parsed)).toEqual([]);
        expect(usesNotMatchingCode(name, parsed)).toEqual([]);

        expect(text).not.toContain('\r');
        expect(text).not.toContain('\u001b');
      },
      FIXTURE_TIMEOUT,
    );
  });
});
