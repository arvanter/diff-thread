import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { buildFixtureRepo } from './helpers/build-fixture-repo.js';

const fixturesRoot = fileURLToPath(new URL('../../../fixtures', import.meta.url));

describe('buildFixtureRepo', () => {
  it('builds a two-commit git repo from base/ and head/', async () => {
    const repo = await buildFixtureRepo(`${fixturesRoot}/simple-call-chain`);
    try {
      expect(repo.baseRef).not.toEqual(repo.headRef);
      expect(repo.baseRef).toMatch(/^[0-9a-f]{40}$/);
      expect(repo.headRef).toMatch(/^[0-9a-f]{40}$/);
    } finally {
      await repo.cleanup();
    }
  });
});

/**
 * One scenario per fixture under fixtures/. These assert on the full
 * Walkthrough JSON once `analyze()` is implemented (M1) — left as `.todo`
 * until then, per the brief's testing approach. The description for each
 * records what the assertion will check.
 */
describe.todo('analyze() — fixture scenarios', () => {
  it.todo('simple-call-chain: produces one story ordered a -> b -> c');
  it.todo(
    "changed-interface: Point's added field flags distance() and draw() as having changed types",
  );
  it.todo(
    'shared-helper: calculateTotal renders once, referenced by both handleOrder and handleRefund stories',
  );
  it.todo(
    'cycle: isEven/isOdd mutual recursion terminates the walk and produces one story, not an infinite loop',
  );
  it.todo(
    'dependency-injection: OrderService.placeOrder -> this.logger.log is recorded as an unresolved edge, not guessed',
  );
  it.todo(
    'mechanical-only: formatting + lockfile changes land entirely in mechanicalChanges, with zero stories',
  );
});
