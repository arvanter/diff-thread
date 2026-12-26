import { describe, expect, it } from 'vitest';
import {
  emptyQueue,
  MOST_PRICE,
  putIn,
  queueFor,
  takeCheapest,
  type CheapestFirst,
} from '../../../src/map/boxes/cheapest-first.js';
import { NONE } from '../../../src/map/boxes/lane-grid.js';

/** All that comes out, in its order. */
function takeAll(queue: CheapestFirst, below = MOST_PRICE): number[] {
  const taken: number[] = [];

  for (let place = takeCheapest(queue, below); place !== NONE; place = takeCheapest(queue, below)) {
    taken.push(place);
  }

  return taken;
}

function queueWith(...entries: (readonly [place: number, price: number])[]): CheapestFirst {
  const queue = queueFor(10);

  for (const [place, price] of entries) {
    putIn(queue, place, price);
  }

  return queue;
}

describe('the queue of the cheapest places', () => {
  it('gives the cheapest first', () => {
    expect(takeAll(queueWith([1, 300], [2, 20], [3, 65_535], [4, 0], [5, 120]))).toEqual([
      4, 2, 5, 1, 3,
    ]);
  });

  it('gives of equal ones the last one that was put in', () => {
    expect(takeAll(queueWith([1, 20], [2, 40], [3, 20], [4, 20]))).toEqual([4, 3, 1, 2]);
  });

  it('gives one that was put in twice once, at its lower price', () => {
    expect(takeAll(queueWith([1, 90], [2, 70], [1, 50], [3, 60]))).toEqual([1, 3, 2]);
  });

  it('takes more while it is being emptied', () => {
    const queue = queueWith([1, 20], [2, 40]);

    expect(takeCheapest(queue, MOST_PRICE)).toBe(1);

    putIn(queue, 3, 20);
    putIn(queue, 4, 40);

    expect(takeAll(queue)).toEqual([3, 4, 2]);
  });

  it('goes on to no price at the limit or above', () => {
    const queue = queueWith([1, 20], [2, 40], [3, 60]);

    expect(takeAll(queue, 40)).toEqual([1]);
    expect(takeAll(queue, 41)).toEqual([2]);
  });

  it('gives all of a price that it has begun, also when the limit falls to that price', () => {
    const queue = queueWith([1, 20], [2, 20], [3, 21]);

    expect(takeCheapest(queue, 40)).toBe(2);
    expect(takeAll(queue, 20)).toEqual([1]);
  });

  it('counts each time that a place is put in', () => {
    expect(queueWith([1, 90], [2, 70], [1, 50]).count).toBe(3);
  });

  it('refuses a place that costs 65,536 or more, and doesn’t count it', () => {
    const queue = queueFor(10);

    expect(putIn(queue, 1, 65_536)).toBe(false);
    expect(putIn(queue, 2, 65_535)).toBe(true);
    expect(queue.count).toBe(1);
    expect(takeAll(queue)).toEqual([2]);
  });

  it('is full after 1,048,576 places, also when they are the same ones', () => {
    const queue = queueFor(1_000_000);

    for (let i = 0; i < 1_048_576; i += 1) {
      putIn(queue, i % 1_000_000, i < 1_000_000 ? 8 : 7);
    }

    expect(putIn(queue, 1, 6)).toBe(false);
    expect(queue.count).toBe(1_048_576);
    expect(takeCheapest(queue, MOST_PRICE)).toBe(48_575);
  });

  it('is empty again for the next search, with the old prices forgotten', () => {
    const queue = queueWith([1, 20], [2, 40], [3, 60]);

    takeCheapest(queue, MOST_PRICE);
    emptyQueue(queue);

    expect(queue.count).toBe(0);
    expect(takeAll(queue)).toEqual([]);

    putIn(queue, 3, 60);
    putIn(queue, 2, 90);

    expect(takeAll(queue)).toEqual([3, 2]);
  });
});
