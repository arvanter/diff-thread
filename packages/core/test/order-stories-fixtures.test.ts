import { describe, expect, it } from 'vitest';
import { findEntryPoints, orderStories } from '../src/pipeline/index.js';
import { symbolIdToKey, type Story, type SymbolId } from '../src/types/index.js';
import { describeStories, nameOf } from './helpers/story-graph.js';
import { graphFixture } from './helpers/map-fixture.js';

const FIXTURE_TIMEOUT = 120_000;

interface FixtureStories {
  entryPoints: SymbolId[];
  stories: Story[];
  viaNotInContext: string[];
}

async function storiesOf(name: string): Promise<FixtureStories> {
  const { buckets, graph } = await graphFixture(name);
  const changes = buckets.storyChanges;
  const entryPoints = findEntryPoints({ changes, graph });
  const stories = orderStories({ entryPoints, changes, graph });
  const contextKeys = new Set(
    graph.context.symbols.map((context) => symbolIdToKey(context.symbol)),
  );
  const viaNotInContext = stories
    .flatMap((story) => story.steps.flatMap((step) => step.via ?? []))
    .map(symbolIdToKey)
    .filter((key) => !contextKeys.has(key));

  return { entryPoints, stories, viaNotInContext };
}

async function describeFixture(
  name: string,
): Promise<{ entryPoints: string[]; stories: string[][] }> {
  const first = await storiesOf(name);
  const second = await storiesOf(name);

  expect(second).toEqual(first);
  expect(first.viaNotInContext).toEqual([]);

  return { entryPoints: first.entryPoints.map(nameOf), stories: describeStories(first.stories) };
}

describe('findEntryPoints and orderStories on fixtures', { timeout: FIXTURE_TIMEOUT }, () => {
  it('cycle: starts at renderNode, declared first, and stops at the edge back to it', async () => {
    expect(await describeFixture('cycle')).toEqual({
      entryPoints: ['src/render.ts#renderNode'],
      stories: [['src/render.ts#renderNode', '  src/render.ts#renderChildren']],
    });
  });

  it('shared-helper: shows calculateTotal in the first story and refers to it from the second', async () => {
    expect(await describeFixture('shared-helper')).toEqual({
      entryPoints: ['src/handle-order.ts#handleOrder', 'src/handle-refund.ts#handleRefund'],
      stories: [
        ['src/handle-order.ts#handleOrder', '  src/calculate-total.ts#calculateTotal'],
        ['src/handle-refund.ts#handleRefund', '  -> src/calculate-total.ts#calculateTotal [0]'],
      ],
    });
  });

  it('chain-through-unchanged: reaches c from a through the unchanged b', async () => {
    expect(await describeFixture('chain-through-unchanged')).toEqual({
      entryPoints: ['src/a.ts#a'],
      stories: [['src/a.ts#a', '  src/c.ts#c (via src/b.ts#b)']],
    });
  });
});
