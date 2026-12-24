import { EdgeKind, Side } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { circleSteps } from '../../src/model/circle-steps.js';
import type { Connection } from '../../src/model/connections.js';
import { linkAt, placeAt } from '../helpers/link-places.js';

const { from: pay, to: send } = linkAt();
const back: Connection = { ...linkAt(), from: send, to: pay };

/** The steps of a circle in which `pay` uses `send`, and `send` uses `pay` at a place that isn’t known. */
const stepsWith = (link: Connection | undefined): ReturnType<typeof circleSteps> =>
  circleSteps([pay, send, pay], (from) => (from === pay ? link : back));

describe('the steps of a circle', () => {
  it('lead from each piece of code to the next, back to the first', () => {
    const steps = stepsWith(linkAt(placeAt([2, 0], [2, 4])));

    expect(steps.map(({ from, to }) => [from, to])).toEqual([
      [pay, send],
      [send, pay],
    ]);
  });

  it('have the first place in the new code that calls or uses the next one, whatever its number', () => {
    const { typeUsage, reference, call } = EdgeKind;
    const asType = placeAt([1, 0], [1, 4], { kinds: [typeUsage] });
    const both = placeAt([2, 0], [2, 4], { kinds: [reference, typeUsage] });
    const called = placeAt([3, 0], [3, 4], { kinds: [call] });
    const before = placeAt([1, 0], [1, 4], { side: Side.base });

    expect(stepsWith(linkAt(asType, both, called, before))[0]).toMatchObject({
      place: both,
      others: 3,
    });
    expect(stepsWith(linkAt(asType, called))[0]).toMatchObject({ place: called, others: 1 });
    expect(stepsWith(linkAt(called))[0]).toMatchObject({ place: called, others: 0 });
    expect(stepsWith(linkAt(asType, before))[0]).not.toHaveProperty('place');
  });

  it('have no place where none is known', () => {
    const [first, second] = stepsWith(undefined);

    expect(first).toEqual({ from: pay, to: send, others: 0 });
    expect(second).toEqual({ from: send, to: pay, link: back, others: 0 });
  });
});
