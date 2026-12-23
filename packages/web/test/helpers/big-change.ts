import {
  FactKind,
  SymbolKind,
  UnresolvedReason,
  type Edge,
  type EdgeUses,
  type Fact,
  type ReviewPackage,
  type Story,
  type StoryStep,
  type SymbolId,
} from '@diffthread/core/types';
import {
  added,
  call,
  fullStep,
  gap,
  hunkOf,
  packageOf,
  sharedStep,
  symbolAt,
  unchanged,
  useAt,
} from './review-package.js';

const DEPTHS = [0, 1, 2, 3, 3, 2, 1, 2, 3];
const INDEXES = [...DEPTHS.keys()];

/** Short, or long and broken between its words, or long with no place to break it. */
function nameAt(storyIndex: number, index: number): string {
  if (index % 3 === 1) {
    return `loadEverythingThatStep${String(index)}Needs`;
  }

  return index % 3 === 2 || storyIndex % 4 === 3
    ? `loadeverythingthatthestepafterthisoneneeds${String(index)}`
    : `handle${String(index)}`;
}

function pieceAt(storyIndex: number, index: number): SymbolId {
  return symbolAt(
    `src/area-${String(storyIndex % 4)}/story-${String(storyIndex)}.service.ts`,
    `Story${String(storyIndex)}Service.${nameAt(storyIndex, index)}`,
  );
}

function onTheWayTo(storyIndex: number, index: number): SymbolId[] {
  const filePath = `src/unchanged/helper-${String(storyIndex)}.ts`;
  const names = index % 3 === 0 ? ['only'] : ['first', 'second'];

  return index === 0
    ? []
    : names.map((name) => symbolAt(filePath, `${name}HelperOfStep${String(index)}`));
}

function depthOf(index: number): number {
  return DEPTHS[index] ?? 0;
}

function parentOf(index: number): number {
  return DEPTHS.lastIndexOf(depthOf(index) - 1, index);
}

function stepAt(storyIndex: number, index: number): StoryStep {
  const symbol = pieceAt(storyIndex, index);
  const via = onTheWayTo(storyIndex, index);
  const change = added(symbol, hunkOf(symbol.filePath, 1 + ((index * 11) % 60), index % 5));

  return {
    ...fullStep({ ...change, kind: SymbolKind.method }, depthOf(index)),
    ...(via.length === 0 ? {} : { via }),
  };
}

function edgesTo(storyIndex: number, index: number): Edge[] {
  const symbol = pieceAt(storyIndex, index);
  const way = [pieceAt(storyIndex, parentOf(index)), ...onTheWayTo(storyIndex, index), symbol];

  return [
    ...way.slice(1).map((to, at) => call(way[at] ?? symbol, to)),
    call(symbol, pieceAt(storyIndex, (index * 4) % DEPTHS.length)),
    ...(hasGap(index)
      ? [gap(symbol, `this.handlers[key${String(index)}](...)`, UnresolvedReason.anyTyped)]
      : []),
  ];
}

function hasGap(index: number): boolean {
  return index % 4 === 1;
}

/** For each story: 9 changed pieces, 14 unchanged ones on the way, 2 gaps, and a piece of the story before. */
export function bigChange(storyCount = 15): ReviewPackage {
  const storyIndexes = Array.from({ length: storyCount }, (_, index) => index);
  const inEachStory = <T>(partsOf: (storyIndex: number, index: number) => T[]): T[] =>
    storyIndexes.flatMap((storyIndex) => INDEXES.flatMap((index) => partsOf(storyIndex, index)));

  const stories: Story[] = storyIndexes.map((storyIndex) => ({
    entryPoint: pieceAt(storyIndex, 0),
    steps: [
      ...INDEXES.map((index) => stepAt(storyIndex, index)),
      ...(storyIndex === 0 ? [] : [sharedStep(pieceAt(storyIndex - 1, 2), storyIndex - 1)]),
    ],
  }));
  const edgeUses: EdgeUses[] = inEachStory((storyIndex, index) =>
    index === 0 ? [] : edgesTo(storyIndex, index).map((edge) => ({ edge, uses: [useAt(index)] })),
  );
  const facts: Fact[] = inEachStory((storyIndex, index) =>
    hasGap(index) ? [{ kind: FactKind.gap, symbol: pieceAt(storyIndex, index) }] : [],
  );

  return packageOf({
    stories,
    edgeUses,
    facts,
    unresolvedEdges: edgeUses.flatMap(({ edge }) => (edge.resolved ? [] : [edge])),
    context: {
      symbols: inEachStory(onTheWayTo).map((symbol, index) => unchanged(symbol, 1 + index)),
      edges: [],
      frontier: [],
    },
  });
}
