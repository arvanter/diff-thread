import { FactKind, type Fact } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { reviewOf } from '../../src/model/review.js';
import {
  fullStep,
  modified,
  packageOf,
  sharedStep,
  story,
  symbolAt,
  unchanged,
} from '../helpers/review-package.js';

const pay = symbolAt('src/pay.ts', 'pay');
const money = symbolAt('src/money.ts', 'Money');
const helper = symbolAt('src/helper.ts', 'helper');
const away = symbolAt('src/away.ts', 'away');

function factsIn(facts: Fact[]): unknown[] {
  const { mapFacts } = reviewOf(
    packageOf({
      stories: [
        story(modified(pay), sharedStep(money, 1), {
          ...fullStep(modified(symbolAt('src/b.ts', 'b')), 1),
          via: [helper],
        }),
        story(modified(money)),
      ],
      context: { symbols: [unchanged(helper, 4), unchanged(away, 9)], edges: [], frontier: [] },
      facts,
    }),
  );

  return mapFacts.map(({ kind, cards, notOnMap }) => [
    kind,
    cards.map(({ code, id }) => `${code.symbol.qualifiedName} ${id}`),
    notOnMap,
  ]);
}

describe('the facts on the map', () => {
  it('are on the cards of their code, never on a tag, and counted when they have no card', () => {
    const closing = (at: typeof pay): Fact => ({
      kind: FactKind.circularDependency,
      from: pay,
      to: at,
      path: [at, pay, at],
    });

    expect(
      factsIn([
        { kind: FactKind.widelyUsed, symbol: money, users: 4 },
        { kind: FactKind.widelyUsed, symbol: pay, users: 3 },
        closing(helper),
        closing(away),
        closing(pay),
        { ...closing(pay), from: helper } as Fact,
      ]),
    ).toEqual([
      ['circular-dependency', ['pay 1-0', 'helper 1-2'], 1],
      ['widely-used', ['pay 1-0', 'Money 2-0'], 0],
    ]);
  });

  it('leave out a kind that nothing has', () => {
    expect(factsIn([])).toEqual([]);
  });
});
