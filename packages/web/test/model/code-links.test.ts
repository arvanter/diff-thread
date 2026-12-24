import {
  EdgeKind,
  Side,
  UnresolvedReason,
  type Story,
  type Walkthrough,
} from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { codeLinks, type CodeLink } from '../../src/model/code-links.js';
import { placesOf } from '../../src/model/link-places.js';
import { storiesOf } from '../../src/model/stories.js';
import {
  added,
  call,
  fullStep,
  gap,
  modified,
  removed,
  story,
  symbolAt,
  useAt,
  walkthroughOf,
} from '../helpers/review-package.js';

const pay = symbolAt('src/pay.ts', 'pay');
const send = symbolAt('src/send.ts', 'send');
const template = symbolAt('src/shared.html', '<template>');

const SHARED: readonly { what: string; stories: Story[] }[] = [
  { what: 'both', stories: [story(removed(template), fullStep(removed(pay), 1))] },
  { what: 'it', stories: [story(removed(template), fullStep(modified(pay), 1))] },
  {
    what: 'the code that uses it',
    stories: [story(modified(template), fullStep(removed(pay), 1))],
  },
];

function linksIn(parts: Partial<Walkthrough>): CodeLink[] {
  const walkthrough = walkthroughOf(parts);

  return codeLinks(walkthrough, storiesOf(walkthrough.stories));
}

const shortOf = ({ from, to, kind, isOldUse }: CodeLink): string =>
  [from.symbol.qualifiedName, to.symbol.qualifiedName, kind, isOldUse ? 'old' : 'new'].join(' ');

describe('codeLinks', () => {
  it('has every link whose two ends are known, in the order of the analysis', () => {
    const links = linksIn({
      stories: [story(modified(pay), fullStep(modified(send), 1))],
      edgeUses: [
        { edge: { ...call(pay, send), kind: EdgeKind.typeUsage }, uses: [useAt(2)] },
        { edge: gap(pay, 'x()', UnresolvedReason.noSymbol), uses: [useAt(3)] },
        { edge: call(send, pay), uses: [useAt(4, { side: Side.base })] },
        { edge: call(pay, send), uses: [useAt(7), useAt(5)] },
      ],
    });

    expect(links.map(shortOf)).toEqual([
      'pay send type-usage new',
      'send pay call old',
      'pay send call new',
    ]);
    expect(links.map(({ spots }) => spots.map(({ start }) => start.line))).toEqual([
      [2],
      [4],
      [7, 5],
    ]);
  });

  it('leads from what uses to what is used, also for a template that components share', () => {
    const links = linksIn({
      stories: [story(modified(template), fullStep(modified(pay), 1))],
      edgeUses: [{ edge: call(template, pay), uses: [] }],
    });

    expect(links.map(shortOf)).toEqual(['pay <template> call new']);
  });

  it.each(SHARED)(
    'has an old use of a shared template when only the old code had $what',
    ({ stories }) => {
      const links = linksIn({ stories, edgeUses: [{ edge: call(template, pay), uses: [] }] });

      expect(links.map(shortOf)).toEqual(['pay <template> call old']);
    },
  );

  it('tells the old code of a name that was removed and added again from the new code', () => {
    const links = linksIn({
      stories: [story(added(pay), fullStep(removed(pay), 1), fullStep(modified(send), 1))],
      edgeUses: [
        { edge: call(pay, send), uses: [useAt(4)] },
        { edge: call(send, pay), uses: [useAt(4, { side: Side.base })] },
      ],
    });

    expect(links.map(({ from }) => from.piece?.change.change)).toEqual(['added', 'modified']);
    expect(links.map(({ to }) => to.piece?.change.change)).toEqual(['modified', 'removed']);
  });
});

const DIFFERENCES = [
  { what: 'side', spot: { side: Side.base } },
  { what: 'file', spot: { filePath: 'src/pay.html' } },
  { what: 'end', spot: { end: { line: 5, column: 1 } } },
  { what: 'exactness', spot: { isExact: false } },
];

describe('placesOf', () => {
  const at = (line: number, column = 2) => ({
    side: Side.head,
    filePath: 'src/pay.ts',
    start: { line, column },
    end: { line, column: column + 4 },
    isExact: true,
  });

  it('has a place once, with every way in which the code is used there', () => {
    const places = placesOf([
      { kind: EdgeKind.typeUsage, spots: [at(4), at(9)] },
      { kind: EdgeKind.call, spots: [at(4), at(4, 8)] },
    ]);

    expect(places).toEqual([
      { spot: at(4), kinds: [EdgeKind.call, EdgeKind.typeUsage] },
      { spot: at(9), kinds: [EdgeKind.typeUsage] },
      { spot: at(4, 8), kinds: [EdgeKind.call] },
    ]);
  });

  it.each(DIFFERENCES)('keeps two places apart that differ only in their $what', ({ spot }) => {
    const places = placesOf([{ kind: EdgeKind.call, spots: [at(4), { ...at(4), ...spot }] }]);

    expect(places).toHaveLength(2);
  });
});
