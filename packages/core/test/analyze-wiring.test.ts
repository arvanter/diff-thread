import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Pipeline from '../src/pipeline/index.js';
import type { ProjectChoice } from '../src/pipeline/index.js';
import { ResourceRole } from '../src/pipeline/resource-owners.js';
import {
  EdgeKind,
  FactKind,
  FileDiffStatus,
  FrontierReason,
  MechanicalReason,
  Side,
  UnresolvedReason,
} from '../src/types/index.js';
import type {
  FileDiff,
  SymbolChange,
  ResolvedRevisions,
  VcsAdapter,
  VcsResolveRevisionsOptions,
} from '../src/types/index.js';

const stageControl = vi.hoisted(() => ({
  parseDiffThrows: false,
  parseDiffResult: [] as unknown[],
  loaded: {},
  choice: { projects: [] as ProjectChoice['projects'], totalFiles: 0 },
  loadProjectsError: undefined as ((signal: AbortSignal | undefined) => Error) | undefined,
}));

vi.mock('../src/pipeline/index.js', async (importOriginal) => {
  const actual = await importOriginal<typeof Pipeline>();

  return {
    ...actual,
    parseDiff: vi.fn(() => {
      if (stageControl.parseDiffThrows) {
        throw new Error('parseDiff failed');
      }

      return stageControl.parseDiffResult;
    }),
    chooseProject: vi.fn(async () => stageControl.choice),
    loadProjects: vi.fn(async (options: { signal?: AbortSignal }) => {
      if (stageControl.loadProjectsError !== undefined) {
        throw stageControl.loadProjectsError(options.signal);
      }

      return stageControl.loaded;
    }),
    mapHunksToSymbols: vi.fn(async () => ({
      changes: [],
      formattingOnly: [],
      unattributedHunks: [],
      resourceOwners: [],
      linkedResources: { base: [], head: [] },
      warnings: [],
    })),
    buildChangeGraph: vi.fn(async () => ({
      edges: [],
      context: { symbols: [], edges: [], frontier: [] },
      typeInfo: [],
      warnings: [],
      declarations: [],
      callSites: [],
      directCallers: [],
      edgeUses: [],
      symbolRanges: [],
    })),
    findEntryPoints: vi.fn(() => []),
    orderStories: vi.fn(() => []),
    findFacts: vi.fn(() => []),
    bucketMechanical: vi.fn(() => ({
      storyChanges: [],
      mechanicalChanges: [],
      testChanges: [],
      changedTests: { imported: [], unresolved: [] },
      warnings: [],
    })),
    collectCode: vi.fn(async () => ({ sources: [], setAside: [] })),
  };
});

const pipeline = await import('../src/pipeline/index.js');
const {
  analyze,
  AnalysisAbortedError,
  AnalysisStage,
  buildReviewPackage,
  UNCOMMITTED_CHANGES_DIAGNOSTIC,
} = await import('../src/analyze.js');

const BASE_SHA = 'a'.repeat(40);
const HEAD_SHA = 'b'.repeat(40);
const RAW_DIFF = 'diff --git a/x.ts b/x.ts\n(sentinel)\n';
const PARSED_FILES: FileDiff[] = [
  {
    repoId: 'my-repo',
    oldPath: 'x.ts',
    newPath: 'x.ts',
    status: 'modified',
    binary: false,
    hunks: [],
  },
];

interface FakeVcs extends VcsAdapter {
  resolveCalls: VcsResolveRevisionsOptions[];
  diffCalls: { revisions: ResolvedRevisions; signal: AbortSignal | undefined }[];
  cleanupCount: number;
}

function fakeVcs(
  overrides: Partial<ResolvedRevisions> = {},
  hooks: { onDiff?: () => void; diffError?: Error; resolveError?: Error } = {},
): FakeVcs {
  const vcs: FakeVcs = {
    resolveCalls: [],
    diffCalls: [],
    cleanupCount: 0,
    resolveRevisions: async (options) => {
      vcs.resolveCalls.push(options);

      if (hooks.resolveError !== undefined) {
        throw hooks.resolveError;
      }

      return {
        repoRoot: '/work/my-repo',
        headRef: options.headRef ?? 'HEAD',
        baseCommit: BASE_SHA,
        headCommit: HEAD_SHA,
        basePath: '/tmp/dt-base',
        headPath: '/tmp/dt-head',
        hasUncommittedChanges: false,
        cleanup: async () => {
          vcs.cleanupCount += 1;
        },
        ...overrides,
      };
    },
    getUnifiedDiff: async (revisions, signal) => {
      vcs.diffCalls.push({ revisions, signal });
      hooks.onDiff?.();

      if (hooks.diffError !== undefined) {
        throw hooks.diffError;
      }

      return RAW_DIFF;
    },
  };

  return vcs;
}

const LOADED = {
  project: 'tsconfig.json',
  base: {
    project: 'base-project',
    root: '/base',
    projectFiles: [],
    resolvedImport: () => undefined,
    resolveModule: () => undefined,
  },
  head: {
    project: 'head-project',
    root: '/head',
    projectFiles: [],
    resolvedImport: () => undefined,
    resolveModule: () => undefined,
  },
  warnings: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  stageControl.parseDiffThrows = false;
  stageControl.parseDiffResult = PARSED_FILES;
  stageControl.loaded = LOADED;
  stageControl.choice = {
    projects: [{ project: 'web/tsconfig.app.json', changedFiles: 3, heldFiles: 3 }],
    totalFiles: 5,
  };
  stageControl.loadProjectsError = undefined;
});

describe('analyze() wiring', () => {
  it('passes the resolved commits, not symbolic refs, to getUnifiedDiff', async () => {
    const vcs = fakeVcs();

    await analyze({ vcs, repoRoot: '/work/my-repo/src', baseRef: 'main', headRef: 'feature' });

    expect(vcs.resolveCalls).toEqual([
      { repoRoot: '/work/my-repo/src', baseRef: 'main', headRef: 'feature' },
    ]);
    expect(vcs.diffCalls).toHaveLength(1);
    expect(vcs.diffCalls[0]?.revisions.baseCommit).toBe(BASE_SHA);
    expect(vcs.diffCalls[0]?.revisions.headCommit).toBe(HEAD_SHA);
  });

  it('feeds the adapter diff text into parseDiff, and its files into mapHunksToSymbols', async () => {
    await analyze({ vcs: fakeVcs(), repoRoot: '/work/my-repo', baseRef: 'main' });

    expect(pipeline.parseDiff).toHaveBeenCalledWith({ repoId: 'my-repo', rawDiff: RAW_DIFF });
    expect(pipeline.mapHunksToSymbols).toHaveBeenCalledWith(
      expect.objectContaining({ files: PARSED_FILES }),
    );
    expect(pipeline.bucketMechanical).toHaveBeenCalledWith(
      expect.objectContaining({ repoId: 'my-repo' }),
    );
  });

  it('leaves the head default to the adapter and records the ref it used', async () => {
    const vcs = fakeVcs();
    const walkthrough = await analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main' });

    expect(vcs.resolveCalls[0]).not.toHaveProperty('headRef');
    expect(walkthrough.metadata.headRef).toBe('HEAD');
  });

  it('records refs as given and the compared commits in metadata, with no clock fields', async () => {
    const walkthrough = await analyze({
      vcs: fakeVcs(),
      repoRoot: '/work/my-repo',
      baseRef: 'main',
      headRef: 'feature',
    });

    expect(walkthrough.schemaVersion).toBe('0.17.0');
    expect(walkthrough.metadata).toEqual({
      baseRef: 'main',
      headRef: 'feature',
      baseCommit: BASE_SHA,
      headCommit: HEAD_SHA,
      project: 'tsconfig.json',
      warnings: [],
    });
  });

  it('keeps absolute and temporary paths out of the Walkthrough', async () => {
    const walkthrough = await analyze({
      vcs: fakeVcs(),
      repoRoot: '/work/my-repo',
      baseRef: 'main',
    });
    const json = JSON.stringify(walkthrough);

    expect(json).not.toContain('/work/');
    expect(json).not.toContain('/tmp/');
  });

  it('passes the signal to both adapter calls', async () => {
    const controller = new AbortController();
    const vcs = fakeVcs();

    await analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main', signal: controller.signal });

    expect(vcs.resolveCalls[0]?.signal).toBe(controller.signal);
    expect(vcs.diffCalls[0]?.signal).toBe(controller.signal);
  });

  it('rejects empty refs before touching the adapter', async () => {
    const vcs = fakeVcs();

    await expect(analyze({ vcs, repoRoot: '/r', baseRef: ' ' })).rejects.toThrow(
      'base ref must not be empty',
    );
    await expect(analyze({ vcs, repoRoot: '/r', baseRef: 'main', headRef: '' })).rejects.toThrow(
      'head ref must not be empty',
    );
    expect(vcs.resolveCalls).toHaveLength(0);
  });

  describe('loading projects', () => {
    it('passes the checkouts, the project and the signal to loadProjects', async () => {
      const controller = new AbortController();

      await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        project: 'apps/web/tsconfig.app.json',
        signal: controller.signal,
      });

      expect(pipeline.loadProjects).toHaveBeenCalledWith({
        revisions: expect.objectContaining({
          repoRoot: '/work/my-repo',
          basePath: '/tmp/dt-base',
          headPath: '/tmp/dt-head',
        }) as unknown,
        project: 'apps/web/tsconfig.app.json',
        signal: controller.signal,
      });
    });

    it('chooses the project from the parsed files and loads it when none is given', async () => {
      const { signal } = new AbortController();

      await analyze({ vcs: fakeVcs(), repoRoot: '/work/my-repo', baseRef: 'main', signal });

      expect(pipeline.chooseProject).toHaveBeenCalledWith({
        files: PARSED_FILES,
        revisions: expect.objectContaining({ basePath: '/tmp/dt-base' }) as unknown,
        signal,
      });
      expect(pipeline.loadProjects).toHaveBeenCalledWith(
        expect.objectContaining({ project: 'web/tsconfig.app.json' }),
      );
    });

    it('chooses none when one is given', async () => {
      const stages: string[] = [];

      await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        project: 'tsconfig.json',
        onStage: (stage) => stages.push(stage),
      });

      expect(pipeline.chooseProject).not.toHaveBeenCalled();
      expect(stages).not.toContain('choose-project');
    });

    it('hands the loaded projects to both symbol stages', async () => {
      await analyze({ vcs: fakeVcs(), repoRoot: '/work/my-repo', baseRef: 'main' });

      expect(pipeline.mapHunksToSymbols).toHaveBeenCalledWith(
        expect.objectContaining({ projects: LOADED }),
      );
      expect(pipeline.buildChangeGraph).toHaveBeenCalledWith(
        expect.objectContaining({ projects: LOADED }),
      );
    });

    it('hands the parsed files and the changes to buildChangeGraph, with no signal key when none is given', async () => {
      await analyze({ vcs: fakeVcs(), repoRoot: '/work/my-repo', baseRef: 'main' });

      expect(pipeline.buildChangeGraph).toHaveBeenCalledWith(
        expect.objectContaining({ files: PARSED_FILES, changes: [] }),
      );
      expect(vi.mocked(pipeline.buildChangeGraph).mock.calls[0]?.[0]).not.toHaveProperty('signal');
    });

    it('hands the linked templates and styles from mapHunksToSymbols to buildChangeGraph', async () => {
      const linkedResources = {
        base: [],
        head: [
          {
            path: 'src/a.html',
            kind: ResourceRole.template,
            shared: false,
            symbol: { filePath: 'src/a.ts', qualifiedName: 'A.<template>' },
            users: [{ filePath: 'src/a.ts', qualifiedName: 'A' }],
            entries: [
              {
                user: { filePath: 'src/a.ts', qualifiedName: 'A' },
                entries: [{ start: 12, end: 24 }],
              },
            ],
          },
        ],
      };

      vi.mocked(pipeline.mapHunksToSymbols).mockResolvedValueOnce({
        changes: [],
        formattingOnly: [],
        unattributedHunks: [],
        resourceOwners: [],
        linkedResources,
        warnings: [],
      });

      await analyze({ vcs: fakeVcs(), repoRoot: '/work/my-repo', baseRef: 'main' });

      expect(pipeline.buildChangeGraph).toHaveBeenCalledWith(
        expect.objectContaining({ linkedResources }),
      );
    });

    it('passes the graph’s context through, and builds unresolvedEdges from the changed-symbol edges only', async () => {
      const changed = { repoId: 'my-repo', filePath: 'src/a.ts', qualifiedName: 'a' };
      const nearby = { repoId: 'my-repo', filePath: 'src/b.ts', qualifiedName: 'b' };
      const gap = {
        resolved: false as const,
        from: changed,
        toHint: 'this.handler(...)',
        kind: EdgeKind.call,
        reason: UnresolvedReason.callbackProperty,
      };
      const context = {
        symbols: [
          { symbol: nearby, incomingDistance: 1, line: 3, affectedBySignatureChange: true },
        ],
        edges: [{ resolved: true as const, from: nearby, to: nearby, kind: EdgeKind.call }],
        frontier: [{ symbol: nearby, reasons: [FrontierReason.depthLimit], line: 3 }],
      };

      vi.mocked(pipeline.buildChangeGraph).mockResolvedValueOnce({
        edges: [{ resolved: true, from: nearby, to: changed, kind: 'call' }, gap],
        context,
        typeInfo: [],
        warnings: [],
        declarations: [],
        callSites: [],
        directCallers: [],
        edgeUses: [],
        symbolRanges: [],
      });

      const walkthrough = await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
      });

      expect(walkthrough.context).toEqual(context);
      expect(walkthrough.unresolvedEdges).toEqual([gap]);
    });

    it('passes the graph’s edge uses through to the Walkthrough', async () => {
      const from = { repoId: 'my-repo', filePath: 'src/a.ts', qualifiedName: 'a' };
      const to = { repoId: 'my-repo', filePath: 'src/b.ts', qualifiedName: 'b' };
      const edge = { resolved: true as const, from, to, kind: EdgeKind.call };
      const edgeUses = [
        {
          edge,
          uses: [{ side: Side.head, start: { line: 4, column: 2 }, end: { line: 4, column: 3 } }],
        },
      ];

      vi.mocked(pipeline.buildChangeGraph).mockResolvedValueOnce({
        edges: [edge],
        context: { symbols: [], edges: [], frontier: [] },
        typeInfo: [],
        warnings: [],
        declarations: [],
        callSites: [],
        directCallers: [],
        edgeUses,
        symbolRanges: [],
      });

      const walkthrough = await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
      });

      expect(walkthrough.edgeUses).toEqual(edgeUses);
      expect(Object.keys(walkthrough).indexOf('edgeUses')).toBe(
        Object.keys(walkthrough).indexOf('unresolvedEdges') + 1,
      );
    });

    it('passes the signal to buildChangeGraph', async () => {
      const controller = new AbortController();

      await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        signal: controller.signal,
      });

      expect(pipeline.buildChangeGraph).toHaveBeenCalledWith(
        expect.objectContaining({ signal: controller.signal }),
      );
    });

    it('passes the signal to mapHunksToSymbols', async () => {
      const controller = new AbortController();

      await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        signal: controller.signal,
      });

      expect(pipeline.mapHunksToSymbols).toHaveBeenCalledWith(
        expect.objectContaining({ signal: controller.signal }),
      );
    });

    it('hands the mapped symbols and the parsed files to bucketMechanical', async () => {
      const mapped = {
        changes: [],
        formattingOnly: [],
        unattributedHunks: [],
        resourceOwners: [],
        linkedResources: { base: [], head: [] },
        warnings: [],
      };

      vi.mocked(pipeline.mapHunksToSymbols).mockResolvedValueOnce(mapped);

      await analyze({ vcs: fakeVcs(), repoRoot: '/work/my-repo', baseRef: 'main' });

      const [options] = vi.mocked(pipeline.bucketMechanical).mock.calls[0] ?? [];

      expect(options?.files).toBe(PARSED_FILES);
      expect(options?.projects).toBe(LOADED);
      expect(options?.changes).toBe(mapped.changes);
      expect(options?.formattingOnly).toBe(mapped.formattingOnly);
      expect(options?.unattributedHunks).toBe(mapped.unattributedHunks);
    });

    it('buckets right after mapping and gives only the story changes to the graph, entry points and stories', async () => {
      const storyChanges: SymbolChange[] = [];
      const mechanicalChanges = [
        { repoId: 'my-repo', filePath: 'package.json', reason: MechanicalReason.config },
      ];
      const testChanges = [{ attached: false as const, repoId: 'my-repo', filePath: 'a.test.ts' }];

      vi.mocked(pipeline.bucketMechanical).mockReturnValueOnce({
        storyChanges,
        mechanicalChanges,
        testChanges,
        changedTests: { imported: [], unresolved: [] },
        warnings: [],
      });

      const walkthrough = await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
      });
      const orderOf = (stage: { mock: { invocationCallOrder: number[] } }): number =>
        stage.mock.invocationCallOrder[0] ?? -1;

      expect(orderOf(vi.mocked(pipeline.mapHunksToSymbols))).toBeLessThan(
        orderOf(vi.mocked(pipeline.bucketMechanical)),
      );
      expect(orderOf(vi.mocked(pipeline.bucketMechanical))).toBeLessThan(
        orderOf(vi.mocked(pipeline.buildChangeGraph)),
      );
      expect(vi.mocked(pipeline.buildChangeGraph).mock.calls[0]?.[0].changes).toBe(storyChanges);
      expect(vi.mocked(pipeline.findEntryPoints).mock.calls[0]?.[0].changes).toBe(storyChanges);
      expect(vi.mocked(pipeline.orderStories).mock.calls[0]?.[0].changes).toBe(storyChanges);
      expect(walkthrough.mechanicalChanges).toBe(mechanicalChanges);
      expect(walkthrough.testChanges).toBe(testChanges);
      expect(walkthrough.unclassifiedChanges).toEqual([]);
    });

    it('finds the facts last, from the story changes, graph, stories and mechanical changes, and lists them after the edge uses', async () => {
      const symbol = { repoId: 'my-repo', filePath: 'src/a.ts', qualifiedName: 'a' };
      const storyChanges: SymbolChange[] = [];
      const mechanicalChanges = [
        { repoId: 'my-repo', filePath: 'package.json', reason: MechanicalReason.config },
      ];
      const graph = {
        edges: [],
        context: { symbols: [], edges: [], frontier: [] },
        typeInfo: [],
        warnings: [],
        declarations: [],
        callSites: [],
        directCallers: [{ symbol, callers: [] }],
        edgeUses: [],
        symbolRanges: [],
      };
      const stories = [{ entryPoint: symbol, steps: [] }];
      const facts = [{ kind: FactKind.gap, symbol }];

      vi.mocked(pipeline.bucketMechanical).mockReturnValueOnce({
        storyChanges,
        mechanicalChanges,
        testChanges: [],
        changedTests: { imported: [], unresolved: [] },
        warnings: [],
      });
      vi.mocked(pipeline.buildChangeGraph).mockResolvedValueOnce(graph);
      vi.mocked(pipeline.orderStories).mockReturnValueOnce(stories);
      vi.mocked(pipeline.findFacts).mockReturnValueOnce(facts);

      const walkthrough = await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
      });
      const [options] = vi.mocked(pipeline.findFacts).mock.calls[0] ?? [];

      expect(options?.changes).toBe(storyChanges);
      expect(options?.graph).toBe(graph);
      expect(options?.stories).toBe(stories);
      expect(options?.mechanicalChanges).toBe(mechanicalChanges);
      expect(walkthrough.facts).toBe(facts);
      expect(Object.keys(walkthrough).indexOf('facts')).toBe(
        Object.keys(walkthrough).indexOf('edgeUses') + 1,
      );
      expect(JSON.stringify(walkthrough)).not.toContain('directCallers');
    });

    it('finds the facts with what the changed tests import, and lists the lost imports after the tests', async () => {
      const symbol = { repoId: 'my-repo', filePath: 'src/a.ts', qualifiedName: 'a' };
      const lost = { repoId: 'my-repo', filePath: 'src/a.test.ts', specifier: './b' };
      const changedTests = { imported: [symbol], unresolved: [lost] };

      vi.mocked(pipeline.bucketMechanical).mockReturnValueOnce({
        storyChanges: [],
        mechanicalChanges: [],
        testChanges: [],
        changedTests,
        warnings: [],
      });

      const walkthrough = await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
      });
      const keys = Object.keys(walkthrough);

      expect(vi.mocked(pipeline.findFacts).mock.calls[0]?.[0].changedTests).toBe(changedTests);
      expect(walkthrough.unresolvedTestImports).toBe(changedTests.unresolved);
      expect(keys.indexOf('unresolvedTestImports')).toBe(keys.indexOf('testChanges') + 1);
      expect(JSON.stringify(walkthrough)).not.toContain('"src/a.ts"');
    });

    it('records the project and its warnings in metadata', async () => {
      stageControl.loaded = {
        ...LOADED,
        project: 'apps/web/tsconfig.app.json',
        warnings: ['package import `x` did not resolve from the checkout (head)'],
      };

      const walkthrough = await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        project: 'apps/web/tsconfig.app.json',
      });

      expect(walkthrough.metadata.project).toBe('apps/web/tsconfig.app.json');
      expect(walkthrough.metadata.warnings).toEqual([
        'package import `x` did not resolve from the checkout (head)',
      ]);
    });

    it('merges the loader, mapper and graph warnings in code point order', async () => {
      stageControl.loaded = {
        ...LOADED,
        warnings: ['package import `x` did not resolve from the checkout (head)'],
      };
      vi.mocked(pipeline.mapHunksToSymbols).mockResolvedValueOnce({
        changes: [],
        formattingOnly: [],
        unattributedHunks: [],
        resourceOwners: [],
        linkedResources: { base: [], head: [] },
        warnings: [
          'src/z.ts: Z templateUrl `URL`: not a string literal (base)',
          'Src/a.ts: A templateUrl `URL`: not a string literal (head)',
        ],
      });
      vi.mocked(pipeline.buildChangeGraph).mockResolvedValueOnce({
        edges: [],
        context: { symbols: [], edges: [], frontier: [] },
        typeInfo: [],
        warnings: ['src/m.html (template of src/m.ts#M): not linked: pipes `date` (head)'],
        declarations: [],
        callSites: [],
        directCallers: [],
        edgeUses: [],
        symbolRanges: [],
      });
      vi.mocked(pipeline.bucketMechanical).mockReturnValueOnce({
        storyChanges: [],
        mechanicalChanges: [],
        testChanges: [],
        changedTests: { imported: [], unresolved: [] },
        warnings: [
          'test `a.test.ts`: import `@app/a` did not resolve, so it may be linked to fewer changes',
        ],
      });

      const walkthrough = await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
      });

      expect(walkthrough.metadata.warnings).toEqual([
        'Src/a.ts: A templateUrl `URL`: not a string literal (head)',
        'package import `x` did not resolve from the checkout (head)',
        'src/m.html (template of src/m.ts#M): not linked: pipes `date` (head)',
        'src/z.ts: Z templateUrl `URL`: not a string literal (base)',
        'test `a.test.ts`: import `@app/a` did not resolve, so it may be linked to fewer changes',
      ]);
    });

    it('reports a load stopped by the signal as the abort, and cleans up once', async () => {
      const controller = new AbortController();
      const vcs = fakeVcs();

      stageControl.loadProjectsError = (signal) => {
        controller.abort();

        return signal?.reason instanceof Error ? signal.reason : new Error('aborted');
      };

      await expect(
        analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main', signal: controller.signal }),
      ).rejects.toBeInstanceOf(AnalysisAbortedError);
      expect(pipeline.mapHunksToSymbols).not.toHaveBeenCalled();
      expect(vcs.cleanupCount).toBe(1);
    });
  });

  describe('cleanup', () => {
    it('runs exactly once on success', async () => {
      const vcs = fakeVcs();

      await analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main' });
      expect(vcs.cleanupCount).toBe(1);
    });

    it('runs exactly once when a later stage throws', async () => {
      stageControl.parseDiffThrows = true;
      const vcs = fakeVcs();

      await expect(analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main' })).rejects.toThrow(
        'parseDiff failed',
      );
      expect(vcs.cleanupCount).toBe(1);
    });

    it('runs exactly once when getUnifiedDiff rejects', async () => {
      const vcs = fakeVcs({}, { diffError: new Error('git diff failed') });

      await expect(analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main' })).rejects.toThrow(
        'git diff failed',
      );
      expect(vcs.cleanupCount).toBe(1);
      expect(pipeline.parseDiff).not.toHaveBeenCalled();
    });

    it('is not called when resolveRevisions rejects (the adapter cleans up after itself)', async () => {
      const vcs = fakeVcs({}, { resolveError: new Error('unknown ref') });

      await expect(analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'nope' })).rejects.toThrow(
        'unknown ref',
      );
      expect(vcs.cleanupCount).toBe(0);
    });

    it('a failing cleanup is reported as a diagnostic and does not discard the result', async () => {
      const diagnostics: string[] = [];
      const walkthrough = await analyze({
        vcs: fakeVcs({ cleanup: async () => Promise.reject(new Error('EBUSY')) }),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        onDiagnostic: (message) => diagnostics.push(message),
      });

      expect(walkthrough.schemaVersion).toBe('0.17.0');
      expect(diagnostics).toEqual([expect.stringContaining('EBUSY')]);
    });

    it('a failing cleanup does not replace the stage error', async () => {
      stageControl.parseDiffThrows = true;
      await expect(
        analyze({
          vcs: fakeVcs({ cleanup: async () => Promise.reject(new Error('EBUSY')) }),
          repoRoot: '/work/my-repo',
          baseRef: 'main',
        }),
      ).rejects.toThrow('parseDiff failed');
    });
  });

  describe('repo id', () => {
    const remote = { url: 'https://github.com/acme/app.git', id: 'github.com/acme/app' };

    it('uses the repoId option first', async () => {
      const walkthrough = await analyze({
        vcs: fakeVcs({ remote }),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        repoId: 'custom',
      });

      expect(walkthrough.repos).toEqual([{ id: 'custom', remoteUrl: remote.url }]);
    });

    it('falls back to the remote id', async () => {
      const walkthrough = await analyze({
        vcs: fakeVcs({ remote }),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
      });

      expect(walkthrough.repos).toEqual([{ id: remote.id, remoteUrl: remote.url }]);
    });

    it('falls back to the top-level directory name, with no remoteUrl key', async () => {
      const walkthrough = await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo/packages/x',
        baseRef: 'main',
      });

      expect(walkthrough.repos).toEqual([{ id: 'my-repo' }]);
      expect(walkthrough.repos[0]).not.toHaveProperty('remoteUrl');
    });

    it('skips blank values', async () => {
      const walkthrough = await analyze({
        vcs: fakeVcs({ remote: { url: remote.url, id: ' ' } }),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        repoId: '',
      });

      expect(walkthrough.repos[0]?.id).toBe('my-repo');
    });

    it('fails, and cleans up, when no id can be derived', async () => {
      const vcs = fakeVcs({ repoRoot: '/' });

      await expect(analyze({ vcs, repoRoot: '/', baseRef: 'main' })).rejects.toThrow(
        'could not derive a repo id',
      );
      expect(vcs.cleanupCount).toBe(1);
    });
  });

  describe('diagnostics', () => {
    it('reports uncommitted changes via onDiagnostic, never in the Walkthrough', async () => {
      const diagnostics: string[] = [];
      const walkthrough = await analyze({
        vcs: fakeVcs({ hasUncommittedChanges: true }),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        onDiagnostic: (message) => diagnostics.push(message),
      });

      expect(diagnostics).toEqual([UNCOMMITTED_CHANGES_DIAGNOSTIC]);
      expect(walkthrough.metadata.warnings).toEqual([]);
      expect(JSON.stringify(walkthrough)).not.toContain('uncommitted');
    });

    it('sends nothing for a clean checkout', async () => {
      const diagnostics: string[] = [];

      await analyze({
        vcs: fakeVcs(),
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        onDiagnostic: (message) => diagnostics.push(message),
      });
      expect(diagnostics).toEqual([]);
    });
  });

  describe('abort', () => {
    it('rejects without resolving when the signal is already aborted', async () => {
      const controller = new AbortController();

      controller.abort();
      const vcs = fakeVcs();

      await expect(
        analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main', signal: controller.signal }),
      ).rejects.toBeInstanceOf(AnalysisAbortedError);
      expect(vcs.resolveCalls).toHaveLength(0);
      expect(vcs.cleanupCount).toBe(0);
    });

    it('stops after resolution and still cleans up', async () => {
      const controller = new AbortController();
      const vcs = fakeVcs();
      const resolve = vcs.resolveRevisions;

      vcs.resolveRevisions = async (options) => {
        const revisions = await resolve(options);

        controller.abort();

        return revisions;
      };

      await expect(
        analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main', signal: controller.signal }),
      ).rejects.toBeInstanceOf(AnalysisAbortedError);
      expect(vcs.diffCalls).toHaveLength(0);
      expect(vcs.cleanupCount).toBe(1);
    });

    it('stops between later stages and still cleans up', async () => {
      const controller = new AbortController();
      const vcs = fakeVcs({}, { onDiff: () => controller.abort() });

      await expect(
        analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main', signal: controller.signal }),
      ).rejects.toBeInstanceOf(AnalysisAbortedError);
      expect(pipeline.parseDiff).not.toHaveBeenCalled();
      expect(vcs.cleanupCount).toBe(1);
    });

    it('reports a stage failure caused by the abort as the abort, keeping the cause', async () => {
      const controller = new AbortController();
      const killed = new Error('git exited with signal SIGINT');
      const vcs = fakeVcs({}, { onDiff: () => controller.abort(), diffError: killed });

      const error: unknown = await analyze({
        vcs,
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        signal: controller.signal,
      }).catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(AnalysisAbortedError);
      expect((error as Error).cause).toBe(killed);
      expect(vcs.cleanupCount).toBe(1);
    });

    it('stays an abort when cleanup also fails', async () => {
      const controller = new AbortController();
      const vcs = fakeVcs(
        { cleanup: async () => Promise.reject(new Error('EBUSY')) },
        { onDiff: () => controller.abort() },
      );

      await expect(
        analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main', signal: controller.signal }),
      ).rejects.toBeInstanceOf(AnalysisAbortedError);
    });
  });
});

const WALKTHROUGH_STAGES = [
  'resolve-revisions',
  'get-unified-diff',
  'parse-diff',
  'choose-project',
  'load-projects',
  'map-hunks-to-symbols',
  'bucket-mechanical',
  'build-change-graph',
  'find-entry-points',
  'order-stories',
  'find-facts',
];
const ALL_STAGES = [...WALKTHROUGH_STAGES, 'collect-code', 'cleanup'];

function recorder(): { stages: string[]; onStage: (stage: string) => void } {
  const stages: string[] = [];

  return { stages, onStage: (stage) => stages.push(stage) };
}

describe('the project of a change', () => {
  const OPTIONS = { repoRoot: '/work/my-repo', baseRef: 'main' };
  const SEVERAL: ProjectChoice = {
    projects: [
      { project: 'core/tsconfig.json', changedFiles: 4, heldFiles: 5 },
      { project: 'web/tsconfig.json', changedFiles: 2, heldFiles: 2 },
    ],
    totalFiles: 9,
  };

  it('is told before its code is loaded, with the changed files in it and the others', async () => {
    const seen: unknown[] = [];

    await analyze({
      ...OPTIONS,
      vcs: fakeVcs(),
      onProject: (chosen) => {
        seen.push(chosen, vi.mocked(pipeline.loadProjects).mock.calls.length);
      },
    });

    expect(seen).toEqual([
      { project: 'web/tsconfig.app.json', changedFiles: 3, otherChangedFiles: 2 },
      0,
    ]);
  });

  it('is not told or asked for when it is given', async () => {
    stageControl.choice = SEVERAL;
    const onProject = vi.fn();
    const pickProject = vi.fn();

    await analyze({ ...OPTIONS, vcs: fakeVcs(), project: 'tsconfig.json', onProject, pickProject });

    expect(onProject).not.toHaveBeenCalled();
    expect(pickProject).not.toHaveBeenCalled();
  });

  it('is asked for when there are several, while the checkouts exist, and the answer is opened', async () => {
    stageControl.choice = SEVERAL;
    stageControl.loaded = { ...LOADED, project: 'core/tsconfig.json' };
    const { signal } = new AbortController();
    const vcs = fakeVcs();
    const asked: unknown[] = [];
    const told: unknown[] = [];

    const walkthrough = await analyze({
      ...OPTIONS,
      vcs,
      signal,
      pickProject: async (...question) => {
        asked.push(...question, vcs.cleanupCount);

        return Promise.resolve('core/tsconfig.json');
      },
      onProject: (chosen) => told.push(chosen),
    });

    expect(asked).toEqual([SEVERAL.projects, signal, 0]);
    expect(told).toEqual([
      { project: 'core/tsconfig.json', changedFiles: 5, otherChangedFiles: 4 },
    ]);
    expect(pipeline.loadProjects).toHaveBeenCalledWith(
      expect.objectContaining({ project: 'core/tsconfig.json' }),
    );
    expect(walkthrough.metadata.project).toBe('core/tsconfig.json');
  });

  it('is not asked for when there is only one', async () => {
    const pickProject = vi.fn();

    await analyze({ ...OPTIONS, vcs: fakeVcs(), pickProject });

    expect(pickProject).not.toHaveBeenCalled();
  });

  it('is refused with a list of the projects when there are several and nobody can be asked', async () => {
    stageControl.choice = SEVERAL;
    const vcs = fakeVcs();

    await expect(analyze({ ...OPTIONS, vcs })).rejects.toThrow(
      /core\/tsconfig\.json \(4 changed files\), web\/tsconfig\.json \(2 changed files\).*--project <path>/,
    );
    expect(pipeline.loadProjects).not.toHaveBeenCalled();
    expect(vcs.cleanupCount).toBe(1);
  });

  it('is refused when the answer is not one of those it asked about', async () => {
    stageControl.choice = SEVERAL;

    await expect(
      analyze({ ...OPTIONS, vcs: fakeVcs(), pickProject: async () => Promise.resolve('x.json') }),
    ).rejects.toThrow(/'x\.json' .*\(a bug\)/);
    expect(pipeline.loadProjects).not.toHaveBeenCalled();
  });

  it('stops as aborted, and removes the checkouts, when it is stopped while it waits for an answer', async () => {
    stageControl.choice = SEVERAL;
    const controller = new AbortController();
    const vcs = fakeVcs();

    await expect(
      analyze({
        ...OPTIONS,
        vcs,
        signal: controller.signal,
        pickProject: async () => {
          controller.abort();

          return Promise.reject(new Error('the question was closed'));
        },
      }),
    ).rejects.toBeInstanceOf(AnalysisAbortedError);
    expect(vcs.cleanupCount).toBe(1);
  });
});

describe('buildReviewPackage() wiring', () => {
  const COLLECTED = {
    sources: [{ repoId: 'my-repo', head: { filePath: 'x.ts', text: 'x\n' } }],
    setAside: [
      { repoId: 'my-repo', filePath: 'yarn.lock', status: FileDiffStatus.modified, hunks: [] },
    ],
  };

  it('gives the Walkthrough analyze() gives, byte for byte, with the collected code beside it', async () => {
    vi.mocked(pipeline.collectCode).mockResolvedValueOnce(COLLECTED);

    const options = { repoRoot: '/work/my-repo', baseRef: 'main', headRef: 'feature' };
    const walkthrough = await analyze({ ...options, vcs: fakeVcs() });
    const reviewPackage = await buildReviewPackage({ ...options, vcs: fakeVcs() });

    expect(JSON.stringify(reviewPackage)).toBe(JSON.stringify({ walkthrough, ...COLLECTED }));
  });

  it('collects the code last, from the finished Walkthrough, the parsed files and the checkouts, before they are removed', async () => {
    const controller = new AbortController();
    const vcs = fakeVcs();
    const cleanupsWhenCollecting: number[] = [];

    vi.mocked(pipeline.collectCode).mockImplementationOnce(async () => {
      cleanupsWhenCollecting.push(vcs.cleanupCount);

      return COLLECTED;
    });

    const { walkthrough } = await buildReviewPackage({
      vcs,
      repoRoot: '/work/my-repo',
      baseRef: 'main',
      signal: controller.signal,
    });
    const [options] = vi.mocked(pipeline.collectCode).mock.calls[0] ?? [];

    expect(options).toEqual({
      walkthrough,
      files: PARSED_FILES,
      checkouts: { base: '/tmp/dt-base', head: '/tmp/dt-head' },
      signal: controller.signal,
    });
    expect(options?.walkthrough).toBe(walkthrough);
    expect(cleanupsWhenCollecting).toEqual([0]);
    expect(vcs.cleanupCount).toBe(1);
  });

  it('never collects code for analyze(), whose result holds none', async () => {
    const walkthrough = await analyze({
      vcs: fakeVcs(),
      repoRoot: '/work/my-repo',
      baseRef: 'main',
    });

    expect(pipeline.collectCode).not.toHaveBeenCalled();
    expect(walkthrough).not.toHaveProperty('sources');
    expect(walkthrough).not.toHaveProperty('setAside');
  });

  it('reports the collecting as a stage of its own, before the cleanup', async () => {
    const { stages, onStage } = recorder();

    await buildReviewPackage({
      vcs: fakeVcs(),
      repoRoot: '/work/my-repo',
      baseRef: 'main',
      onStage,
    });

    expect(stages).toEqual(ALL_STAGES);
  });

  it('removes the checkouts when the collecting fails, and when it is aborted', async () => {
    const controller = new AbortController();
    const [failing, aborted] = [fakeVcs(), fakeVcs()];
    const options = { repoRoot: '/work/my-repo', baseRef: 'main' };

    vi.mocked(pipeline.collectCode).mockRejectedValueOnce(new Error('EIO'));
    await expect(buildReviewPackage({ ...options, vcs: failing })).rejects.toThrow('EIO');

    vi.mocked(pipeline.collectCode).mockImplementationOnce(({ signal }) => {
      controller.abort();
      signal?.throwIfAborted();

      return Promise.resolve(COLLECTED);
    });
    await expect(
      buildReviewPackage({ ...options, vcs: aborted, signal: controller.signal }),
    ).rejects.toBeInstanceOf(AnalysisAbortedError);

    expect([failing.cleanupCount, aborted.cleanupCount]).toEqual([1, 1]);
  });

  it('refuses an empty ref and a signal already aborted before it resolves anything', async () => {
    const vcs = fakeVcs();
    const controller = new AbortController();

    controller.abort();

    await expect(
      buildReviewPackage({ vcs, repoRoot: '/work/my-repo', baseRef: ' ' }),
    ).rejects.toThrow('base ref must not be empty');
    await expect(
      buildReviewPackage({
        vcs,
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        signal: controller.signal,
      }),
    ).rejects.toBeInstanceOf(AnalysisAbortedError);
    expect(vcs.resolveCalls).toHaveLength(0);
  });
});

describe('analyze() stage reports', () => {
  it('reports every stage once, in order, as it starts', async () => {
    const { stages, onStage } = recorder();

    await analyze({ vcs: fakeVcs(), repoRoot: '/work/my-repo', baseRef: 'main', onStage });

    expect(stages).toEqual([...WALKTHROUGH_STAGES, 'cleanup']);
  });

  it('names the stages with the AnalysisStage constants', () => {
    expect(Object.values(AnalysisStage)).toEqual(ALL_STAGES);
  });

  it('reports cleanup after a stage that throws, and nothing past the failing stage', async () => {
    const { stages, onStage } = recorder();

    stageControl.parseDiffThrows = true;

    await expect(
      analyze({ vcs: fakeVcs(), repoRoot: '/work/my-repo', baseRef: 'main', onStage }),
    ).rejects.toThrow('parseDiff failed');
    expect(stages).toEqual(['resolve-revisions', 'get-unified-diff', 'parse-diff', 'cleanup']);
  });

  it('reports only resolve-revisions when resolving fails, as there is nothing to clean up', async () => {
    const { stages, onStage } = recorder();
    const vcs = fakeVcs({}, { resolveError: new Error('bad ref') });

    await expect(
      analyze({ vcs, repoRoot: '/work/my-repo', baseRef: 'main', onStage }),
    ).rejects.toThrow('bad ref');
    expect(stages).toEqual(['resolve-revisions']);
  });

  it('reports no stage after an abort except cleanup', async () => {
    const { stages, onStage } = recorder();
    const controller = new AbortController();
    const vcs: FakeVcs = fakeVcs();
    const resolveRevisions = vcs.resolveRevisions.bind(vcs);

    vcs.resolveRevisions = async (options) => {
      const resolved = await resolveRevisions(options);

      controller.abort();

      return resolved;
    };

    await expect(
      analyze({
        vcs,
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        signal: controller.signal,
        onStage,
      }),
    ).rejects.toBeInstanceOf(AnalysisAbortedError);
    expect(stages).toEqual(['resolve-revisions', 'cleanup']);
    expect(vcs.cleanupCount).toBe(1);
  });

  it('still removes the checkouts and keeps the result when onStage throws on cleanup', async () => {
    const vcs = fakeVcs();
    const diagnostics: string[] = [];
    const walkthrough = await analyze({
      vcs,
      repoRoot: '/work/my-repo',
      baseRef: 'main',
      onDiagnostic: (message) => diagnostics.push(message),
      onStage: (stage) => {
        if (stage === AnalysisStage.cleanup) {
          throw new Error('progress display failed');
        }
      },
    });

    expect(walkthrough.schemaVersion).toBe('0.17.0');
    expect(vcs.cleanupCount).toBe(1);
    expect(diagnostics).toEqual([
      'the onStage callback failed on cleanup: progress display failed',
    ]);
  });

  it('still removes the checkouts when onStage and then onDiagnostic throw on cleanup', async () => {
    const vcs = fakeVcs();

    await expect(
      analyze({
        vcs,
        repoRoot: '/work/my-repo',
        baseRef: 'main',
        onDiagnostic: () => {
          throw new Error('diagnostic sink failed');
        },
        onStage: (stage) => {
          if (stage === AnalysisStage.cleanup) {
            throw new Error('progress display failed');
          }
        },
      }),
    ).rejects.toThrow('diagnostic sink failed');
    expect(vcs.cleanupCount).toBe(1);
  });

  it('gives the same Walkthrough with and without onStage, so no timing reaches it', async () => {
    const plain = await analyze({ vcs: fakeVcs(), repoRoot: '/work/my-repo', baseRef: 'main' });
    const reported = await analyze({
      vcs: fakeVcs(),
      repoRoot: '/work/my-repo',
      baseRef: 'main',
      onStage: () => undefined,
    });

    expect(JSON.stringify(reported)).toBe(JSON.stringify(plain));
  });
});
