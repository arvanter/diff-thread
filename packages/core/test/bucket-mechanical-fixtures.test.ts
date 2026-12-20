import { describe, expect, it } from 'vitest';
import { isTestFile } from '../src/pipeline/file-rules.js';
import { findEntryPoints, orderStories } from '../src/pipeline/index.js';
import { StoryStepType, type SymbolId } from '../src/types/index.js';
import { describeMechanical, describeTest } from './helpers/describe-buckets.js';
import { describeStories } from './helpers/story-graph.js';
import { graphFixture, type MapFixtureOptions } from './helpers/map-fixture.js';

const FIXTURE_TIMEOUT = 120_000;

interface FixtureBuckets {
  stories: string[][];
  mechanical: string[];
  tests: string[];
  testPaths: string[];
  sameChanges: boolean;
  json: string;
  warnings: string[];
}

async function bucketsOf(name: string): Promise<FixtureBuckets> {
  const { buckets, graph } = await graphFixture(name);
  const changes = buckets.storyChanges;
  const entryPoints = findEntryPoints({ changes, graph });
  const stories = orderStories({ entryPoints, changes, graph });
  const symbols: SymbolId[] = [
    ...entryPoints,
    ...stories.flatMap((story) =>
      story.steps.flatMap((step) => [
        ...(step.via ?? []),
        step.type === StoryStepType.full ? step.step.symbolChange.symbol : step.symbol,
      ]),
    ),
    ...graph.context.symbols.map((context) => context.symbol),
  ];

  return {
    stories: describeStories(stories),
    mechanical: buckets.mechanicalChanges.map(describeMechanical),
    tests: buckets.testChanges.map(describeTest),
    testPaths: symbols.map((symbol) => symbol.filePath).filter(isTestFile),
    sameChanges: graph.typeInfo.length === changes.length,
    json: JSON.stringify([buckets.mechanicalChanges, buckets.testChanges, buckets.warnings]),
    warnings: buckets.warnings,
  };
}

async function twice(name: string): Promise<FixtureBuckets> {
  const first = await bucketsOf(name);
  const second = await bucketsOf(name);

  expect(second.json).toBe(first.json);
  expect(first.testPaths).toEqual([]);
  expect(first.sameChanges).toBe(true);

  return first;
}

describe('bucketMechanical on fixtures, through orderStories', { timeout: FIXTURE_TIMEOUT }, () => {
  it('mechanical-only: no stories, and every changed file listed once with its reason', async () => {
    const { stories, mechanical, tests } = await twice('mechanical-only');

    expect({ stories, mechanical, tests }).toEqual({
      stories: [],
      mechanical: [
        '.prettierrc config',
        'Models/Order.Designer.cs generated',
        'README.md not-in-project [-1,3 +1,3]',
        'index.html not-in-project [-1,2 +1,2]',
        'logo.png not-in-project []',
        'package-lock.json lockfile',
        'package.json config',
        'scripts/tool.ts not-in-project [-1,1 +1,1]',
        'src/api.generated.ts generated',
        'src/assets/i18n/en.json not-in-project [-1,3 +1,3]',
        'src/empty.ts outside-declarations []',
        'src/greet.ts formatting-only [-1,3 +1,4]',
        'src/index.ts outside-declarations [-1,3 +1,3]',
        'tsconfig.json config',
      ],
      tests: [],
    });
  });

  it('test-attachment: each changed test is linked to the changed code it imports, and none is in a story', async () => {
    const { stories, mechanical, tests, warnings } = await twice('test-attachment');

    expect(warnings).toEqual([]);

    expect({ stories, mechanical, tests }).toEqual({
      stories: [['src/cart.ts#total'], ['src/cart.ts#Cart.add'], ['src/legacy.ts#legacy']],
      mechanical: ['src/renamed.test.ts rename-or-move from src/moved.test.ts'],
      tests: [
        'src/cart.test.ts -> src/cart.ts#Cart.add',
        'src/cart.test.ts -> src/cart.ts#total',
        'src/format.test.ts unattached',
        'src/legacy.test.ts -> src/legacy.ts#legacy',
        'test/alias.spec.ts -> src/cart.ts#total',
        'test/barrel.spec.ts -> src/cart.ts#total',
        'test/dynamic.spec.ts unattached',
        'test/namespace.spec.ts -> src/cart.ts#Cart.add',
        'test/namespace.spec.ts -> src/cart.ts#total',
      ],
    });
  });
});

describe('bucketMechanical on every fixture', { timeout: 300_000 }, () => {
  it('formatting-only: sum is set aside as formatting-only, average stays in a story', async () => {
    const { stories, mechanical, tests } = await twice('formatting-only');

    expect({ stories, mechanical, tests }).toEqual({
      stories: [['src/math.ts#average']],
      mechanical: ['src/math.ts formatting-only [-1,3 +1,6]'],
      tests: [],
    });
  });

  it('module-wiring: the import line is outside-declarations and the route change is a story step, in one file', async () => {
    const { stories, mechanical, tests } = await twice('module-wiring');

    expect({ stories, mechanical, tests }).toEqual({
      stories: [['src/routes.ts#<module>']],
      mechanical: ['src/routes.ts outside-declarations [-1,3 +1,3]'],
      tests: [],
    });
  });

  it('file-lifecycle: added, deleted, renamed and edited files are each placed once', async () => {
    const { buckets } = await graphFixture('file-lifecycle');

    expect({
      stories: buckets.storyChanges.map(
        (change) => `${change.symbol.filePath}#${change.symbol.qualifiedName}`,
      ),
      mechanical: buckets.mechanicalChanges.map(describeMechanical),
    }).toEqual({
      stories: [
        'src/extra b/added.ts#isEven',
        'src/formatting.ts#formatCount',
        'src/legacy.ts#legacyGreeting',
      ],
      mechanical: ['src/new-name.ts rename-or-move from src/old-name.ts'],
    });
  });

  it.each<[string, MapFixtureOptions]>([
    [
      'package-import',
      { repo: { installed: 'installed', links: { '@acme/shared': 'packages/shared' } } },
    ],
    ['project-flag', { project: 'apps/web/tsconfig.app.json' }],
    ['union-order', {}],
    ['angular-component', { repo: { installed: 'installed' } }],
    ['blank-lines', {}],
    ['no-changed-line', {}],
  ])('%s: places every changed line once, without throwing', async (name, options) => {
    const { buckets, graph } = await graphFixture(name, options);

    expect(graph.typeInfo).toHaveLength(buckets.storyChanges.length);
  });
});
