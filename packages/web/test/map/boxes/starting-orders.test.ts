import { describe, expect, it } from 'vitest';
import type { BoxLink } from '../../../src/map/boxes/arrangement-cost.js';
import { startingOrders } from '../../../src/map/boxes/starting-orders.js';

const link = (first: number, second: number, toSecond = 1): BoxLink => ({
  first,
  second,
  toSecond,
  toFirst: 0,
});

/** Without those that begin further on. */
const fiveOrders = (count: number, links: readonly BoxLink[]): number[][] =>
  startingOrders(count, links).filter((_, i) => i % 4 === 0);

describe('the orders to start from', () => {
  it('are twenty, with each box once in each', () => {
    const orders = startingOrders(4, []);

    expect(orders).toHaveLength(20);

    for (const order of orders) {
      expect([...order].sort((one, other) => one - other)).toEqual([0, 1, 2, 3]);
    }
  });

  it('follow a chain of links from its most and from its least linked box', () => {
    expect(fiveOrders(4, [link(0, 1), link(1, 2), link(2, 3)])).toEqual([
      [0, 1, 2, 3],
      [1, 0, 2, 3],
      [0, 1, 2, 3],
      [3, 2, 1, 0],
      [0, 2, 1, 3],
    ]);
  });

  it('take the boxes of a star by the weight of their lines', () => {
    const star = [link(0, 3), link(1, 3, 4), link(2, 3, 2), link(3, 4)];

    expect(fiveOrders(5, star)).toEqual([
      [0, 1, 2, 3, 4],
      [3, 1, 2, 0, 4],
      [0, 3, 1, 2, 4],
      [0, 1, 3, 2, 4],
      [0, 2, 4, 1, 3],
    ]);
  });

  it('count the links of all boxes that stand before, and not only of the last one', () => {
    const links = [link(0, 1, 8), link(0, 3, 2), link(1, 2, 2), link(1, 3, 2), link(2, 4, 2)];

    expect(fiveOrders(5, links)[1]).toEqual([1, 0, 3, 2, 4]);
  });

  it('count the links of both ways', () => {
    const both: BoxLink = { first: 1, second: 2, toSecond: 1, toFirst: 3 };

    expect(fiveOrders(4, [link(0, 3, 3), both])[1]).toEqual([1, 2, 0, 3]);
  });

  it('begin again a quarter, a half and three quarters further on', () => {
    expect(startingOrders(4, []).slice(0, 4)).toEqual([
      [0, 1, 2, 3],
      [1, 2, 3, 0],
      [2, 3, 0, 1],
      [3, 0, 1, 2],
    ]);
    expect(startingOrders(5, []).slice(0, 4)).toEqual([
      [0, 1, 2, 3, 4],
      [1, 2, 3, 4, 0],
      [2, 3, 4, 0, 1],
      [3, 4, 0, 1, 2],
    ]);
  });

  it('are the same with the links in another order', () => {
    const links = [link(0, 1), link(0, 2, 3), link(1, 4, 2), link(2, 3), link(3, 4, 6)];

    expect(startingOrders(5, [...links].reverse())).toEqual(startingOrders(5, links));
  });

  it('are all the same for one box, and empty for none', () => {
    expect(startingOrders(1, [])).toEqual(Array.from({ length: 20 }, () => [0]));
    expect(startingOrders(0, [])).toEqual(Array.from({ length: 20 }, () => []));
  });
});
