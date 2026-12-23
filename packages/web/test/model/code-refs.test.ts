import { describe, expect, it } from 'vitest';
import { codeRefs } from '../../src/model/code-refs.js';
import { storiesOf } from '../../src/model/stories.js';
import {
  added,
  fullStep,
  modified,
  removed,
  story,
  symbolAt,
  unchanged,
} from '../helpers/review-package.js';

const pay = symbolAt('src/pay.ts', 'pay');
const send = symbolAt('src/send.ts', 'send');
const between = symbolAt('src/between.ts', 'between');

const STORIES = storiesOf([
  story({ ...modified(pay), line: 4 }),
  story({ ...removed(send), line: 7 }, fullStep({ ...added(send), line: 9 }, 1)),
]);

const refTo = codeRefs(STORIES, [unchanged(between, 12)]);

describe('codeRefs', () => {
  it('gives a changed piece with its place and story', () => {
    const ref = refTo(pay);

    expect(ref.piece).toBe(STORIES[0]?.first);
    expect(ref).toMatchObject({
      symbol: pay,
      place: { filePath: 'src/pay.ts', line: 4 },
      piece: { storyNumber: 1 },
    });
  });

  it('gives unchanged code with the line of its declaration and no story', () => {
    expect(refTo(between)).toStrictEqual({
      symbol: between,
      place: { filePath: 'src/between.ts', line: 12, isOldCode: false },
    });
  });

  it('gives code that is nowhere else in the package by its file', () => {
    const unknown = symbolAt('src/other.ts', 'other');

    expect(refTo(unknown)).toStrictEqual({
      symbol: unknown,
      place: { filePath: 'src/other.ts', isOldCode: false },
    });
  });

  it('gives the added piece of a name that was removed and added again, or the removed one for old code', () => {
    expect(refTo(send).place).toEqual({ filePath: 'src/send.ts', line: 9, isOldCode: false });
    expect(refTo(send, { isOldCode: true }).place).toEqual({
      filePath: 'src/send.ts',
      line: 7,
      isOldCode: true,
    });
    expect(refTo(pay, { isOldCode: true }).piece).toBe(STORIES[0]?.first);
  });
});
