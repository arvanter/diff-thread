import {
  StoryStepType,
  symbolIdToKey,
  type Edge,
  type Step,
  type Story,
  type StoryStep,
  type SymbolChange,
  type SymbolId,
} from '../types/index.js';
import type { ChangeGraph } from './build-change-graph.js';
import { storyLinks, type StoryLinks, type StoryNode } from './story-links.js';
import { compareEdges } from './symbol-walk.js';

export interface OrderStoriesOptions {
  entryPoints: SymbolId[];
  changes: SymbolChange[];
  graph: ChangeGraph;
}

const SHARED_STORY_THRESHOLD = 3;

interface Visit {
  key: string;
  depth: number;
  via: SymbolId[];
}

interface Placement {
  ownStoryOf: ReadonlyMap<string, number>;
  shownIn: Map<string, number>;
}

class StorySteps {
  private readonly incoming = new Map<string, Edge[]>();
  private readonly outgoing = new Map<string, Edge[]>();

  constructor(
    private readonly options: OrderStoriesOptions,
    private readonly links: StoryLinks,
  ) {
    for (const edge of [...options.graph.edges].sort(compareEdges)) {
      StorySteps.add(this.outgoing, symbolIdToKey(edge.from), edge);

      if (edge.resolved) {
        StorySteps.add(this.incoming, symbolIdToKey(edge.to), edge);
      }
    }
  }

  private static add(edges: Map<string, Edge[]>, key: string, edge: Edge): void {
    const list = edges.get(key);

    if (list === undefined) {
      edges.set(key, [edge]);
    } else {
      list.push(edge);
    }
  }

  fullSteps(node: StoryNode): Step[] {
    return node.changes.map((index) => {
      const symbolChange = this.options.changes[index];
      const types = this.options.graph.typeInfo[index];

      if (
        symbolChange === undefined ||
        types === undefined ||
        symbolIdToKey(types.symbol) !== node.key ||
        types.change !== symbolChange.change
      ) {
        throw new Error(`orderStories: type info does not line up with change ${node.key}`);
      }

      return {
        symbolChange,
        incoming: [...(this.incoming.get(node.key) ?? [])],
        outgoing: [...(this.outgoing.get(node.key) ?? [])],
        inputTypes: types.inputTypes,
        outputTypes: types.outputTypes,
        hasChangedTypes: types.hasChangedTypes,
      };
    });
  }

  walk(root: string, storyIndex: number, placement: Placement): StoryStep[] {
    const inStory = new Set<string>();
    const steps: StoryStep[] = [];
    const pending: Visit[] = [{ key: root, depth: 0, via: [] }];

    for (let visit = pending.pop(); visit !== undefined; visit = pending.pop()) {
      if (!inStory.has(visit.key)) {
        inStory.add(visit.key);
        pending.push(...this.place(visit, { storyIndex, placement, steps }).reverse());
      }
    }

    return steps;
  }

  private place(
    visit: Visit,
    story: { storyIndex: number; placement: Placement; steps: StoryStep[] },
  ): Visit[] {
    const { storyIndex, placement, steps } = story;
    const node = this.links.nodes.get(visit.key);
    const ownStory = placement.ownStoryOf.get(visit.key);
    const renderedIn =
      ownStory === storyIndex ? undefined : (ownStory ?? placement.shownIn.get(visit.key));
    const place = (): { depth: number; via?: SymbolId[] } => ({
      depth: visit.depth,
      ...(visit.via.length > 0 ? { via: [...visit.via] } : {}),
    });

    if (node === undefined) {
      return [];
    }

    if (renderedIn !== undefined) {
      steps.push({
        ...place(),
        type: StoryStepType.sharedRef,
        symbol: node.symbol,
        renderedInStoryIndex: renderedIn,
      });

      return [];
    }

    placement.shownIn.set(visit.key, storyIndex);
    steps.push(
      ...this.fullSteps(node).map((step) => ({ ...place(), type: StoryStepType.full, step })),
    );

    return (this.links.links.get(visit.key) ?? []).map((link) => ({
      key: link.target,
      depth: visit.depth + 1,
      via: link.via,
    }));
  }
}

function walkAll(
  roots: readonly string[],
  steps: StorySteps,
  ownStoryOf: ReadonlyMap<string, number>,
): StoryStep[][] {
  const placement: Placement = { ownStoryOf, shownIn: new Map() };

  return roots.map((root, index) => steps.walk(root, index, placement));
}

function storyCounts(stories: readonly StoryStep[][]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const story of stories) {
    const keys = new Set(
      story.map((step) =>
        symbolIdToKey(
          step.type === StoryStepType.full ? step.step.symbolChange.symbol : step.symbol,
        ),
      ),
    );

    for (const key of keys) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  return counts;
}

function checkEntryPoints(entryKeys: readonly string[], links: StoryLinks): void {
  const seen = new Set<string>();

  for (const key of entryKeys) {
    if (!links.nodes.has(key)) {
      throw new Error(`orderStories: entry point ${key} is not a changed symbol`);
    }

    if (seen.has(key)) {
      throw new Error(`orderStories: entry point ${key} is given twice`);
    }

    seen.add(key);
  }
}

function checkEveryChangeShown(stories: readonly StoryStep[][], links: StoryLinks): void {
  const shown = new Set(
    stories
      .flat()
      .flatMap((step) =>
        step.type === StoryStepType.full ? [symbolIdToKey(step.step.symbolChange.symbol)] : [],
      ),
  );
  const missing = links.order.find((key) => !shown.has(key));

  if (missing !== undefined) {
    throw new Error(`orderStories: change ${missing} is not in any story`);
  }
}

/**
 * Builds one story per entry point, after one per changed symbol shared by
 * three or more stories, each walking what its symbols reach in reading
 * order (call-site order in the caller). Every change is a full step in
 * exactly one story.
 */
export function orderStories(options: OrderStoriesOptions): Story[] {
  const links = storyLinks(options.changes, options.graph);
  const steps = new StorySteps(options, links);
  const entryKeys = options.entryPoints.map(symbolIdToKey);
  const entrySet = new Set(entryKeys);

  checkEntryPoints(entryKeys, links);

  const counts = storyCounts(walkAll(entryKeys, steps, new Map()));
  const ownStories = links.order.filter(
    (key) => !entrySet.has(key) && (counts.get(key) ?? 0) >= SHARED_STORY_THRESHOLD,
  );
  const starts = [
    ...ownStories.flatMap((key) => links.nodes.get(key)?.symbol ?? []),
    ...options.entryPoints,
  ];
  const ownStoryOf = new Map(ownStories.map((key, index) => [key, index]));
  const stories = walkAll(starts.map(symbolIdToKey), steps, ownStoryOf);

  checkEveryChangeShown(stories, links);

  return starts.map((entryPoint, index) => ({ entryPoint, steps: stories[index] ?? [] }));
}
