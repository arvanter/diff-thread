import { readdirSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ChangeKind,
  EdgeKind,
  FactKind,
  FileDiffStatus,
  LeftOutReason,
  MechanicalReason,
  Side,
  StoryStepType,
  SymbolKind,
  WIDELY_USED_THRESHOLD,
  analyze,
  buildReviewPackage,
  parseDiff,
  symbolIdToKey,
  type DiffHunk,
  type Edge,
  type EdgeUse,
  type EdgeUses,
  type Fact,
  type FileDiff,
  type ReviewPackage,
  type SourcePosition,
  type SymbolId,
  type VcsAdapter,
  type Walkthrough,
} from '@diffthread/core';
import * as git from '@diffthread/vcs-git';
import {
  buildFixtureRepo,
  type FixtureRepoOptions,
} from '../../core/test/helpers/build-fixture-repo.js';
import { reviewOf } from '../../web/src/model/review.js';
import { formatAsJson } from '../src/format-json.js';
import { formatAsText } from '../src/format-text.js';
import {
  byCodePoint,
  leftOutOf,
  lineKeys,
  packageProblems,
  pathOf,
  symbolChanges,
} from './helpers/package-checks.js';
import { pageCodeProblems } from './helpers/page-code-checks.js';
import { pageLinkProblems } from './helpers/page-link-checks.js';
import { pagePartProblems } from './helpers/page-parts-checks.js';
import { pageTableProblems } from './helpers/page-table-checks.js';

const FIXTURES_ROOT = fileURLToPath(new URL('../../../fixtures/', import.meta.url));
const FIXTURE_TIMEOUT = 120_000;

interface FixtureCase {
  repo?: FixtureRepoOptions;
  project?: string;
  /** What the review package holds no content of. Defaults to nothing. */
  leftOut?: readonly string[];
  /** Changed symbols that a changed test loads without an import declaration. Defaults to none. */
  loadedByTests?: readonly string[];
  /** The imports of changed tests that lead nowhere, as `file: import`. Defaults to none. */
  lostImports?: readonly string[];
  /** The code that no changed test imports, written out by hand for the fixtures about it. */
  untested?: readonly string[];
  /** The code that a gap starts in, written out by hand for the fixture about it. */
  withGap?: readonly string[];
}

const INSTALLED: FixtureRepoOptions = { installed: 'installed' };

const FIXTURES: readonly (readonly [string, FixtureCase])[] = [
  ['angular-component', { repo: INSTALLED }],
  ['angular-templates', { repo: INSTALLED }],
  ['anonymous-callback', {}],
  ['blank-lines', {}],
  ['broken-import', { repo: INSTALLED }],
  ['callers-not-updated', {}],
  ['chain-through-unchanged', {}],
  ['changed-interface', {}],
  [
    'changed-tests',
    {
      loadedByTests: ['src/later.ts#loadedLater', 'src/required.ts#required'],
      untested: ['src/label.ts#label', 'src/price.ts#round', 'src/tax.ts#tax'],
    },
  ],
  ['circular-dependency', {}],
  ['cycle', {}],
  ['dependency-injection', {}],
  ['dynamic-access', {}],
  ['file-lifecycle', {}],
  ['formatting-only', {}],
  ['hostile-text', { repo: INSTALLED }],
  ['inherited-constructor', {}],
  [
    'left-out',
    {
      leftOut: [
        `base src/prices.ts: ${LeftOutReason.notUtf8}`,
        `head src/prices.ts: ${LeftOutReason.notUtf8}`,
        `set aside .prettierrc: ${LeftOutReason.binary}`,
        `set aside src/prices.test.ts: ${LeftOutReason.notUtf8}`,
      ],
    },
  ],
  ['letter-case', {}],
  [
    'lost-test-import',
    {
      lostImports: [
        'test/locale.test.ts: import(`../src/locale/${name}`)',
        'test/order.test.ts: ../src/order',
      ],
      untested: [],
    },
  ],
  ['mechanical-only', { leftOut: [`set aside logo.png: ${LeftOutReason.binary}`] }],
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
  [
    'react-state',
    {
      repo: INSTALLED,
      withGap: [
        'src/not-followed.tsx#Both',
        'src/not-followed.tsx#FromCallback',
        'src/not-followed.tsx#FromMap',
        'src/not-followed.tsx#FromOtherPackage',
        'src/not-followed.tsx#FromOwnHook',
        'src/not-followed.tsx#FromReducer',
        'src/not-followed.tsx#FromRef',
        'src/not-followed.tsx#HeldByState',
        'src/not-followed.tsx#Reassigned',
        'src/own-state.tsx#FromOwnState',
      ],
    },
  ],
  ['shared-helper', {}],
  ['signature-change', {}],
  ['simple-call-chain', {}],
  ['symbol-shapes', {}],
  ['test-attachment', {}],
  ['union-order', {}],
  ['widely-used', {}],
];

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

interface FixtureRuns {
  first: Run;
  second: Run;
  packages: ReviewPackage[];
  roots: string[];
}

async function runFixture(name: string, fixture: FixtureCase): Promise<FixtureRuns> {
  const repo = await buildFixtureRepo(`${FIXTURES_ROOT}${name}`, fixture.repo ?? {});

  let rawDiff = '';
  const vcs: VcsAdapter = {
    resolveRevisions: git.resolveRevisions,
    getUnifiedDiff: async (revisions, signal) => {
      rawDiff = await git.getUnifiedDiff(revisions, signal);

      return rawDiff;
    },
  };
  const options = {
    vcs,
    repoRoot: repo.repoRoot,
    baseRef: repo.baseRef,
    headRef: repo.headRef,
    ...(fixture.project !== undefined ? { project: fixture.project } : {}),
  };

  try {
    const first = { walkthrough: await analyze(options), rawDiff };
    const reviewPackage = await buildReviewPackage(options);
    const second = { walkthrough: reviewPackage.walkthrough, rawDiff };

    return {
      first,
      second,
      packages: [reviewPackage, await buildReviewPackage(options)],
      roots: [repo.repoRoot, realpathSync.native(repo.repoRoot)],
    };
  } finally {
    await repo.cleanup();
  }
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

function factName(fact: Fact): string {
  return fact.kind === FactKind.circularDependency
    ? `${fact.kind} ${symbolIdToKey(fact.to)} from ${symbolIdToKey(fact.from)}`
    : `${fact.kind} ${symbolIdToKey(fact.symbol)}`;
}

function keysOfFacts(walkthrough: Walkthrough, kind: FactKind): string[] {
  return walkthrough.facts.flatMap((fact) =>
    fact.kind === kind && 'symbol' in fact ? [symbolIdToKey(fact.symbol)] : [],
  );
}

function linksInto(walkthrough: Walkthrough, key: string): EdgeUses[] {
  return walkthrough.edgeUses.filter(({ edge }) => edge.resolved && symbolIdToKey(edge.to) === key);
}

function hiddenCallers(walkthrough: Walkthrough, key: string): number {
  const entry = walkthrough.context.frontier.find(({ symbol }) => symbolIdToKey(symbol) === key);

  return entry?.hiddenCallers ?? 0;
}

function changedKeys(walkthrough: Walkthrough): string[] {
  return [
    ...new Set(symbolChanges(walkthrough).map((change) => symbolIdToKey(change.symbol))),
  ].sort(byCodePoint);
}

function expectedWidelyUsed(walkthrough: Walkthrough): string[] {
  const inNewCode = new Set(
    symbolChanges(walkthrough)
      .filter((change) => change.change !== ChangeKind.removed)
      .map((change) => symbolIdToKey(change.symbol)),
  );

  return changedKeys(walkthrough).flatMap((key) => {
    const side = inNewCode.has(key) ? Side.head : Side.base;
    const linked = linksInto(walkthrough, key).filter(({ uses }) =>
      uses.some((use) => use.side === side),
    );
    const users = new Set(linked.map(({ edge }) => symbolIdToKey(edge.from))).size;
    const total = users + hiddenCallers(walkthrough, key);

    return total < WIDELY_USED_THRESHOLD ? [] : [`${key} ${String(total)}`];
  });
}

function widelyUsed(walkthrough: Walkthrough): string[] {
  return walkthrough.facts.flatMap((fact) =>
    fact.kind === FactKind.widelyUsed
      ? [`${symbolIdToKey(fact.symbol)} ${String(fact.users)}`]
      : [],
  );
}

function callersNotUpdatedProblems(walkthrough: Walkthrough): string[] {
  const changed = new Set(changedKeys(walkthrough));
  const signatureChanged = new Set(
    symbolChanges(walkthrough)
      .filter((change) => change.change === ChangeKind.signatureChanged)
      .map((change) => symbolIdToKey(change.symbol)),
  );
  const setAside = walkthrough.mechanicalChanges
    .filter(
      ({ reason }) => reason === MechanicalReason.generated || reason === MechanicalReason.config,
    )
    .map(({ filePath }) => filePath);
  const listed = new Set(keysOfFacts(walkthrough, FactKind.callersNotUpdated));
  const showsNotUpdated = (key: string): boolean =>
    linksInto(walkthrough, key).some(
      ({ edge: { from } }) =>
        !changed.has(symbolIdToKey(from)) && !setAside.includes(from.filePath),
    );

  return [
    ...[...listed]
      .filter(
        (key) =>
          !signatureChanged.has(key) ||
          !(showsNotUpdated(key) || hiddenCallers(walkthrough, key) > 0),
      )
      .map((key) => `${key} is listed with no caller left behind`),
    ...[...signatureChanged]
      .filter((key) => !listed.has(key) && showsNotUpdated(key))
      .map((key) => `${key} is not listed`),
  ];
}

const WITHOUT_IMPORT: readonly SymbolKind[] = [
  SymbolKind.template,
  SymbolKind.styles,
  SymbolKind.module,
];

function expectedNoChangedTest({ walkthrough, rawDiff }: Run, fixture: FixtureCase): string[] {
  const deleted = new Set(
    diffFiles({ walkthrough, rawDiff })
      .filter(({ status }) => status === FileDiffStatus.deleted)
      .map(({ oldPath }) => oldPath),
  );
  const tested = new Set([
    ...walkthrough.testChanges.flatMap((test) =>
      test.attached && !deleted.has(test.filePath) ? [symbolIdToKey(test.exercisesSymbol)] : [],
    ),
    ...(fixture.loadedByTests ?? []).map((name) => `${walkthrough.repos[0]?.id ?? ''}:${name}`),
  ]);

  return (fixture.lostImports ?? []).length > 0
    ? []
    : symbolChanges(walkthrough)
        .filter(
          ({ change, kind }) => change !== ChangeKind.removed && !WITHOUT_IMPORT.includes(kind),
        )
        .map(({ symbol }) => symbolIdToKey(symbol))
        .filter((key) => !tested.has(key))
        .sort(byCodePoint);
}

function linksInNewCode(walkthrough: Walkthrough): Set<string> {
  return new Set(
    walkthrough.edgeUses.flatMap(({ edge, uses }) =>
      edge.resolved &&
      edge.kind !== EdgeKind.typeUsage &&
      uses.some((use) => use.side === Side.head)
        ? [`${symbolIdToKey(edge.from)} -> ${symbolIdToKey(edge.to)}`]
        : [],
    ),
  );
}

function circleProblems(walkthrough: Walkthrough): string[] {
  const links = linksInNewCode(walkthrough);
  const shown = symbolChanges(walkthrough).map((change) => symbolIdToKey(change.symbol));
  const changed = new Set(shown);

  return walkthrough.facts.flatMap((fact) => {
    if (fact.kind !== FactKind.circularDependency) {
      return [];
    }

    const path = fact.path.map(symbolIdToKey);
    const steps = path.slice(1).map((key, index) => `${path[index] ?? ''} -> ${key}`);
    const problems = [
      ...(path[0] === symbolIdToKey(fact.to) ? [] : ['does not start where it closes']),
      ...(steps.at(-1) === `${symbolIdToKey(fact.from)} -> ${symbolIdToKey(fact.to)}`
        ? []
        : ['does not end with its closing link']),
      ...(new Set(path).size === path.length - 1 && steps.length > 1 ? [] : ['not one round']),
      ...(steps.every((step) => links.has(step)) ? [] : ['a step with no link in the new code']),
      ...(changed.has(symbolIdToKey(fact.to)) ? [] : ['closes at an unchanged symbol']),
      ...(shown.find((key) => path.includes(key)) === symbolIdToKey(fact.to)
        ? []
        : ['does not close at the first changed symbol the stories show']),
    ];

    return problems.map((problem) => `${factName(fact)}: ${problem}`);
  });
}

function factsBreakingRules(walkthrough: Walkthrough): string[] {
  const names = walkthrough.facts.map(factName);
  const gaps = walkthrough.unresolvedEdges.map(({ from }) => symbolIdToKey(from));

  expect(names).toEqual([...new Set(names)].sort(byCodePoint));
  expect(keysOfFacts(walkthrough, FactKind.gap)).toEqual([...new Set(gaps)].sort(byCodePoint));
  expect(widelyUsed(walkthrough)).toEqual(expectedWidelyUsed(walkthrough));

  return [...callersNotUpdatedProblems(walkthrough), ...circleProblems(walkthrough)];
}

function symbolsWithGapWarning(reviewPackage: ReviewPackage): string[] {
  const gaps = reviewOf(reviewPackage).facts.find(({ kind }) => kind === FactKind.gap);
  const symbols = (gaps?.found ?? []).map(({ code }) => symbolIdToKey(code.symbol));

  return [...new Set(symbols)].sort(byCodePoint);
}

function leakedRoots(output: string, roots: readonly string[]): string[] {
  const forms = roots.flatMap((root) => [
    root,
    root.replaceAll('\\', '/'),
    JSON.stringify(root).slice(1, -1),
  ]);

  return forms.filter((form) => output.includes(form));
}

function leakedPaths(output: string, roots: readonly string[]): string[] {
  return [
    ...leakedRoots(output, roots),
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
    let runs: FixtureRuns;

    beforeAll(async () => {
      runs = await runFixture(name, fixture);
    }, FIXTURE_TIMEOUT);

    it(
      'gives the same JSON and text on two runs, matching the committed snapshots, with every changed line in one place and shown with code',
      async () => {
        const { first, second, roots } = runs;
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
        expect(factsBreakingRules(parsed)).toEqual([]);
        expect(
          parsed.unresolvedTestImports.map(
            ({ filePath, specifier }) => `${filePath}: ${specifier}`,
          ),
        ).toEqual(fixture.lostImports ?? []);
        expect(keysOfFacts(parsed, FactKind.noChangedTest)).toEqual([
          ...new Set(expectedNoChangedTest(first, fixture)),
        ]);

        if (fixture.untested !== undefined) {
          expect(keysOfFacts(parsed, FactKind.noChangedTest)).toEqual(
            fixture.untested.map((name) => `repo:${name}`),
          );
        }

        expect(text).not.toContain('\r');
        expect(text).not.toContain('\u001b');
      },
      FIXTURE_TIMEOUT,
    );

    it('gives a review package with that Walkthrough, where each listed symbol’s code is, both versions of every file it is in, and every change the Walkthrough leaves out, the same on two runs', () => {
      const { first, packages, roots } = runs;
      const [reviewPackage, again] = packages.map((found) => JSON.stringify(found));
      const { walkthrough, ...code } = JSON.parse(reviewPackage ?? '') as ReviewPackage;

      expect(again).toBe(reviewPackage);
      expect(formatAsJson(walkthrough)).toBe(formatAsJson(first.walkthrough));
      expect(
        packageProblems({
          fixtureDir: `${FIXTURES_ROOT}${name}`,
          reviewPackage: { walkthrough, ...code },
          files: diffFiles(first),
        }),
      ).toEqual([]);
      expect(leftOutOf({ walkthrough, ...code })).toEqual(fixture.leftOut ?? []);
      expect(leakedRoots(reviewPackage ?? '', roots)).toEqual([]);
    });

    it('gives the page both versions of every file line by line, with whose each changed line is', () => {
      const [reviewPackage] = runs.packages;

      expect(reviewPackage && pageCodeProblems(reviewPackage)).toEqual([]);
    });

    it('gives the page the lines of every piece, of the unchanged code around it, of each set-aside file and of each gap', () => {
      const [reviewPackage] = runs.packages;

      expect(reviewPackage && pagePartProblems(reviewPackage)).toEqual([]);
    });

    it('gives the page tables that hold every line once, whose it is and each gap, with some code at first', () => {
      const [reviewPackage] = runs.packages;

      expect(reviewPackage && pageTableProblems(reviewPackage)).toEqual([]);
    });

    it('warns on the page of a gap in exactly the code that one starts in', () => {
      const [reviewPackage] = runs.packages;
      const { unresolvedEdges } = runs.first.walkthrough;
      const withGap = new Set(unresolvedEdges.map(({ from }) => symbolIdToKey(from)));
      const warned = reviewPackage && symbolsWithGapWarning(reviewPackage);

      expect(warned).toEqual([...withGap].sort(byCodePoint));

      if (fixture.withGap !== undefined) {
        expect(warned).toEqual(fixture.withGap.map((name) => `repo:${name}`));
      }
    });

    it('gives the page a link for every line on the map and every step of a circle, with its places in the code that uses the other', () => {
      const [reviewPackage] = runs.packages;

      expect(reviewPackage && pageLinkProblems(reviewPackage)).toEqual([]);
    });
  });
});
