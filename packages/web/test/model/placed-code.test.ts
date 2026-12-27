import type { SymbolId, Walkthrough } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { placedCode } from '../../src/model/placed-code.js';
import { reviewOf } from '../../src/model/review.js';
import { markedFile } from '../helpers/marked-file.js';
import {
  added,
  fullStep,
  hunkOf,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
  symbolIn,
  unchanged,
} from '../helpers/review-package.js';

/** `src/pay/send` is `send` in `src/pay/send.ts`. */
const step = (path: string) => fullStep(modified(symbolIn(path)), 1);

const past = (code: SymbolId, path: string) => ({ ...step(path), via: [code] });

const codesOf = (walkthrough: Partial<Walkthrough>) =>
  placedCode(reviewOf(packageOf(walkthrough)).trees);

const namesOf = (codes: ReturnType<typeof codesOf>): string[] =>
  codes.map(({ node }) => node.code.symbol.qualifiedName);

describe('the code with a card', () => {
  const log = symbolIn('src/log');
  const codes = codesOf({
    stories: [
      story(modified(symbolIn('src/pay')), past(log, 'src/write')),
      story(modified(symbolIn('src/refund')), sharedStep(symbolIn('src/pay'), 0), {
        ...past(log, 'src/store'),
      }),
    ],
    context: { symbols: [unchanged(log, 4)], edges: [], frontier: [] },
  });

  it('comes once, at the first card for it, and with the ids of all of them', () => {
    expect(codes.map(({ node, story: number, ids }) => [node.id, number, ids])).toEqual([
      ['1-0', 1, ['1-0']],
      ['1-1', 1, ['1-1', '2-2']],
      ['1-2', 1, ['1-2']],
      ['2-0', 2, ['2-0']],
      ['2-3', 2, ['2-3']],
    ]);
  });

  it('has nothing for a tag, which stands for the card of another story', () => {
    expect(namesOf(codes)).toEqual(['pay', 'log', 'write', 'refund', 'store']);
    expect(codes.flatMap(({ ids }) => ids)).not.toContain('2-1');
  });

  it('is that of the story with the card, also when an earlier story has a tag for it', () => {
    const found = codesOf({
      stories: [
        story(modified(symbolIn('src/pay')), sharedStep(symbolIn('src/log'), 1)),
        story(modified(symbolIn('src/log'))),
      ],
    });

    expect(found.map(({ ids, story: number }) => [ids, number])).toEqual([
      [['1-0'], 1],
      [['2-0'], 2],
    ]);
  });

  it('comes twice for a name that was removed and added again', () => {
    const pay = symbolIn('src/pay');
    const found = codesOf({ stories: [story(added(pay), fullStep(removed(pay), 1))] });

    expect(found.map(({ ids, order }) => [ids, order])).toEqual([
      [['1-0'], 0],
      [['1-1'], 1],
    ]);
  });

  it('is in the order of the stories and their steps, and each says its number in it', () => {
    const inFirst = Array.from({ length: 12 }, (_, index) => `src/z/step${String(11 - index)}`);
    const [first = '', ...rest] = inFirst;
    const many = codesOf({
      stories: [
        story(modified(symbolIn(first)), ...rest.map(step)),
        story(modified(symbolIn('src/a/last'))),
      ],
    });

    expect(namesOf(many)).toEqual([...inFirst.map((path) => path.split('/').at(-1)), 'last']);
    expect(many.map(({ order }) => order)).toEqual(many.map((_, index) => index));
  });

  it('says in which file it is now, and for removed code in which it was', () => {
    const { hunk } = markedFile('src/new/pay.ts', [' kept', '-old']);
    const moved = modified(symbolIn('src/new/pay'), hunk());
    const found = codesOf({
      stories: [
        story({ ...moved, oldFilePath: 'src/old/pay.ts' }),
        story({ ...removed(symbolIn('src/new/fee')), oldFilePath: 'src/old/fee.ts' }),
      ],
    });

    expect(found.map(({ filePath }) => filePath)).toEqual(['src/new/pay.ts', 'src/old/fee.ts']);
  });

  it('is in the file of its lines, also when its name belongs to another one', () => {
    const template = symbolAt('src/page.ts', 'Page.<template>');
    const found = codesOf({
      stories: [story(modified(template, hunkOf('src/page.html', 1, 0)))],
    });

    expect(found.map(({ filePath }) => filePath)).toEqual(['src/page.html']);
  });

  it('is none in a change without a card', () => {
    expect(codesOf({ stories: [] })).toEqual([]);
  });
});
