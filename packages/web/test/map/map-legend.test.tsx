import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MapLegend } from '../../src/map/map-legend.js';
import { PickedKind, type Picked } from '../../src/model/paths.js';
import { reviewOf } from '../../src/model/review.js';
import { codeAt, linked } from '../helpers/made-up-change.js';
import { textOf } from '../helpers/page-text.js';
import { fullStep, modified, packageOf, story, unchanged } from '../helpers/review-package.js';

afterEach(cleanup);

/** Each file has a box of its own, and `log` in `src/b.ts` is unchanged code with a card. */
const REVIEW = reviewOf(
  packageOf({
    stories: [
      story(
        modified(codeAt('a/a1')),
        fullStep(modified(codeAt('a/a2')), 1),
        fullStep(modified(codeAt('b/b1')), 1),
        { ...fullStep(modified(codeAt('b/b2')), 1), via: [codeAt('b/log')] },
      ),
    ],
    edgeUses: linked(
      'a/a1 > a/a2',
      'a/a2 > a/a1',
      'b/b1 > b/b2',
      'b/b2 > b/b1',
      'b/log > b/b2',
      'a/a1 > b/b1',
      'a/a1 > b/log',
    ),
    context: { symbols: [unchanged(codeAt('b/log'), 3)], edges: [], frontier: [] },
  }),
);

const { trees, pathOf, groupedFiles } = REVIEW;
const [group] = groupedFiles.groups;
const [line] = groupedFiles.links;
const [file] = group?.files ?? [];

if (group === undefined || file === undefined || line === undefined) {
  throw new Error('The review has no two boxes.');
}

const saysLonger = (picked: Picked): boolean => {
  render(
    <MapLegend
      trees={trees}
      level={undefined}
      shownPath={{ picked, path: pathOf(picked), onMap: { withoutCard: 0, lines: [] } }}
      hasOpenedCard={false}
      hasReviewed={false}
      helpId="help"
    />,
  );

  return textOf(screen.getByRole('region')).includes('A path can be longer than what is lit');
};

describe('the legend, about a path that can be longer than what is lit', () => {
  it('says so of a box and of a file', () => {
    expect(saysLonger({ kind: PickedKind.group, group })).toBe(true);
    cleanup();
    expect(saysLonger({ kind: PickedKind.file, file })).toBe(true);
  });

  it('doesn’t say so of the links between two boxes, which have an end', () => {
    expect(saysLonger({ kind: PickedKind.groups, line })).toBe(false);
  });

  it('says so of one link of a line only when it has unchanged code at an end', () => {
    const saysOf = [...line.toSecond, ...line.toFirst].map((only) => {
      cleanup();

      const end = only.to.node.code.symbol.qualifiedName;

      return [end, saysLonger({ kind: PickedKind.groups, line, only })];
    });

    expect(saysOf).toEqual([
      ['b1', false],
      ['log', true],
    ]);
  });
});
