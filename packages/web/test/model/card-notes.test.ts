import {
  FactKind,
  FrontierReason,
  Side,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import type { CardNotes } from '../../src/model/card-notes.js';
import { reviewOf } from '../../src/model/review.js';
import {
  added,
  fullStep,
  missing,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
  unchanged,
} from '../helpers/review-package.js';

const pay = symbolAt('src/pay.ts', 'pay');
const settle = symbolAt('src/settle.ts', 'settle');
const helper = symbolAt('src/helper.ts', 'helper');

function notesIn(parts: Partial<Walkthrough>): CardNotes[] {
  const review = reviewOf(
    packageOf({
      stories: [story(modified(pay), { ...fullStep(modified(settle), 1), via: [helper] })],
      ...parts,
      context: {
        symbols: [unchanged(helper, 4)],
        edges: [],
        frontier: parts.context?.frontier ?? [],
      },
    }),
  );

  return review.trees.flatMap(({ nodes }) => nodes.map(({ notes }) => notes));
}

describe('what a card says about its code', () => {
  it('is nothing when there is nothing to say', () => {
    expect(notesIn({})).toEqual([
      { facts: [], gaps: [] },
      { facts: [], gaps: [] },
      { facts: [], gaps: [] },
    ]);
  });

  it('holds each kind of fact once, the warnings first, with its numbers', () => {
    const circle = { kind: FactKind.circularDependency, to: pay, path: [pay, settle, pay] };

    expect(
      notesIn({
        facts: [
          { kind: FactKind.widelyUsed, symbol: pay, users: 7 },
          { kind: FactKind.gap, symbol: pay },
          { ...circle, from: settle },
          { ...circle, from: helper },
          { kind: FactKind.callersNotUpdated, symbol: pay },
          { kind: FactKind.circularDependency, from: pay, to: helper, path: [helper, pay, helper] },
        ],
      }).map(({ facts }) => facts),
    ).toEqual([
      [
        { kind: 'callers-not-updated', count: 1 },
        { kind: 'circular-dependency', count: 2 },
        { kind: 'gap', count: 1 },
        { kind: 'widely-used', count: 1, users: 7 },
      ],
      [{ kind: 'circular-dependency', count: 1 }],
      [],
    ]);
  });

  it('holds each circle that closes at the code, in the order of the facts', () => {
    const circlesIn = (paths: SymbolId[][]): string[][][] =>
      notesIn({
        facts: paths.map((path) => ({
          kind: FactKind.circularDependency,
          from: pay,
          to: path[0] ?? pay,
          path,
        })),
      }).map(({ circles }) =>
        (circles ?? []).map((circle) => circle.map(({ symbol }) => symbol.qualifiedName)),
      );

    expect(
      circlesIn([
        [pay, settle, pay],
        [helper, pay, helper],
        [pay, helper, settle, pay],
      ]),
    ).toEqual([
      [
        ['pay', 'settle', 'pay'],
        ['pay', 'helper', 'settle', 'pay'],
      ],
      [['helper', 'pay', 'helper']],
      [],
    ]);
  });

  it('holds the text of each gap once, also from the old code of a removed piece', () => {
    expect(
      notesIn({
        stories: [
          story(removed(pay), fullStep(added(pay)), fullStep(modified(settle), 1)),
          story(modified(helper), sharedStep(pay, 0)),
        ],
        edgeUses: [
          missing(pay, 'old(...)', Side.base),
          missing(pay, 'new(...)'),
          missing(settle, 'b(...)'),
          missing(settle, 'a(...)'),
          missing(settle, 'b(...)'),
        ],
      }).map(({ gaps }) => gaps),
    ).toEqual([['old(...)'], ['new(...)'], ['b(...)', 'a(...)'], [], []]);
  });

  it('has the fact of a gap wherever there is one, also when the fact is about the new code', () => {
    expect(
      notesIn({
        stories: [story(removed(pay), fullStep(added(pay)), fullStep(modified(settle), 1))],
        edgeUses: [missing(pay, 'old(...)', Side.base), missing(pay, 'new(...)')],
        facts: [
          { kind: FactKind.widelyUsed, symbol: pay, users: 7 },
          { kind: FactKind.gap, symbol: pay },
        ],
      }),
    ).toEqual([
      { facts: [{ kind: FactKind.gap, count: 1 }], gaps: ['old(...)'] },
      {
        facts: [
          { kind: FactKind.gap, count: 1 },
          { kind: FactKind.widelyUsed, count: 1, users: 7 },
        ],
        gaps: ['new(...)'],
      },
      { facts: [], gaps: [] },
    ]);
  });

  it('says where loading stopped, with the callers that were not loaded when they were counted', () => {
    const reasons = [FrontierReason.callerCap];

    expect(
      notesIn({
        context: {
          symbols: [],
          edges: [],
          frontier: [
            { symbol: pay, reasons, line: 1, hiddenCallers: 7 },
            { symbol: helper, reasons: [FrontierReason.depthLimit], line: 4 },
          ],
        },
      }).map(({ stop }) => stop),
    ).toEqual([{ hiddenCallers: 7 }, {}, undefined]);
  });
});
