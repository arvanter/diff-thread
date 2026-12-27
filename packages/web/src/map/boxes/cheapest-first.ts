import { NONE, numberAt } from './lane-grid.js';

/** A price is a whole number below it. */
export const MOST_PRICE = 1 << 16;

const MOST_ENTRIES = 1 << 20;

const ENTRIES_FOR_A_PLACE = 4;

/** Places by their price, with a list for each price that begins with the last one put in. */
export interface CheapestFirst {
  /** For each price the first entry of its list. */
  heads: Int32Array;
  /** For each entry its place, and the next entry of its list. */
  places: Int32Array;
  nexts: Int32Array;
  /** For each place the price it was put in for last. */
  prices: Int32Array;
  count: number;
  cheapest: number;
  dearest: number;
}

export function queueFor(placeCount: number): CheapestFirst {
  const most = Math.min(MOST_ENTRIES, placeCount * ENTRIES_FOR_A_PLACE);

  return {
    heads: new Int32Array(MOST_PRICE).fill(NONE),
    places: new Int32Array(most),
    nexts: new Int32Array(most),
    prices: new Int32Array(placeCount),
    count: 0,
    cheapest: MOST_PRICE,
    dearest: NONE,
  };
}

/** Whether it was put in. A place that is in the queue already may only come again for less. */
export function putIn(queue: CheapestFirst, place: number, price: number): boolean {
  const { heads, places, nexts, prices, count } = queue;

  if (price >= MOST_PRICE || count >= places.length) {
    return false;
  }

  prices[place] = price;
  places[count] = place;
  nexts[count] = numberAt(heads, price);
  heads[price] = count;
  queue.count += 1;
  queue.cheapest = Math.min(queue.cheapest, price);
  queue.dearest = Math.max(queue.dearest, price);

  return true;
}

/**
 * The cheapest place, or none. It goes on to no price of `below` or more, but
 * gives all of a price that it has begun.
 */
export function takeCheapest(queue: CheapestFirst, below: number): number {
  const { heads, places, nexts, prices } = queue;

  while (queue.cheapest <= queue.dearest) {
    const entry = numberAt(heads, queue.cheapest);

    if (entry !== NONE) {
      const place = numberAt(places, entry);

      heads[queue.cheapest] = numberAt(nexts, entry);

      if (numberAt(prices, place) === queue.cheapest) {
        return place;
      }
    } else if (queue.cheapest + 1 < below) {
      queue.cheapest += 1;
    } else {
      return NONE;
    }
  }

  return NONE;
}

export function emptyQueue(queue: CheapestFirst): void {
  queue.heads.fill(NONE, queue.cheapest, queue.dearest + 1);
  queue.count = 0;
  queue.cheapest = MOST_PRICE;
  queue.dearest = NONE;
}
