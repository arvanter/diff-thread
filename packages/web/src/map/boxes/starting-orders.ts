import { linkWeight, type BoxLink } from './arrangement-cost.js';
import { ofBox } from './lane-grid.js';

const STARTS_IN_EACH_ORDER = 4;

interface WeighedPair {
  ends: readonly [number, number];
  weight: number;
}

/** Of equal ones the first. */
function boxWithMost(
  boxes: readonly number[],
  countOf: (box: number) => number,
): number | undefined {
  const most = boxes.reduce((count, box) => Math.max(count, countOf(box)), -Infinity);

  return boxes.find((box) => countOf(box) === most);
}

/** Next always the box that is linked most with all those before it. */
function chainFrom(
  start: number | undefined,
  boxes: readonly number[],
  pairs: readonly WeighedPair[],
): number[] {
  const withThoseBefore = boxes.map(() => 0);
  const chain: number[] = [];
  let left = boxes;
  let next = start;

  while (next !== undefined) {
    const box = next;

    for (const { ends, weight } of pairs.filter((pair) => pair.ends.includes(box))) {
      for (const end of ends) {
        withThoseBefore[end] = ofBox(withThoseBefore, end) + weight;
      }
    }

    chain.push(box);
    left = left.filter((other) => other !== box);
    next = boxWithMost(left, (other) => ofBox(withThoseBefore, other));
  }

  return chain;
}

function turnsOf(order: readonly number[]): number[][] {
  return Array.from({ length: STARTS_IN_EACH_ORDER }, (_, part) => {
    const start = Math.floor((part * order.length) / STARTS_IN_EACH_ORDER);

    return [...order.slice(start), ...order.slice(0, start)];
  });
}

export function startingOrders(count: number, links: readonly BoxLink[]): number[][] {
  const boxes = Array.from({ length: count }, (_, box) => box);
  const pairs = links.map(({ first, second, toSecond, toFirst }): WeighedPair => ({
    ends: [first, second],
    weight: linkWeight(toSecond + toFirst),
  }));
  const linked = boxes.map((box) =>
    pairs.reduce((sum, { ends, weight }) => sum + (ends.includes(box) ? weight : 0), 0),
  );
  const linksOf = (box: number): number => ofBox(linked, box);

  const mostInTheMiddle = [...boxes]
    .sort((one, other) => linksOf(other) - linksOf(one) || one - other)
    .reduce<number[]>((order, box, i) => (i % 2 === 0 ? [...order, box] : [box, ...order]), []);

  return [
    boxes,
    chainFrom(boxWithMost(boxes, linksOf), boxes, pairs),
    chainFrom(
      boxWithMost(boxes, (box) => -linksOf(box)),
      boxes,
      pairs,
    ),
    mostInTheMiddle,
    [...boxes.filter((box) => box % 2 === 0), ...boxes.filter((box) => box % 2 === 1)],
  ].flatMap(turnsOf);
}
