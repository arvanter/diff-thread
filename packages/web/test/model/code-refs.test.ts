import { MechanicalReason } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { codeRefs, isUnchanged } from '../../src/model/code-refs.js';
import { storiesOf } from '../../src/model/stories.js';
import {
  REPO,
  added,
  fullStep,
  modified,
  removed,
  story,
  symbolAt,
  unchanged,
  walkthroughOf,
} from '../helpers/review-package.js';

const pay = symbolAt('src/pay.ts', 'pay');
const send = symbolAt('src/send.ts', 'send');
const between = symbolAt('src/between.ts', 'between');

const STORIES = storiesOf([
  story({ ...modified(pay), line: 4 }),
  story({ ...removed(send), line: 7 }, fullStep({ ...added(send), line: 9 }, 1)),
]);

const refTo = codeRefs(
  STORIES,
  walkthroughOf({
    context: { symbols: [unchanged(between, 12)], edges: [], frontier: [] },
    mechanicalChanges: Object.values(MechanicalReason).map((reason) => ({
      repoId: REPO,
      filePath: `src/${reason}.ts`,
      reason,
    })),
  }),
);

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

  it('tells code apart that is in a changed file no story shows, generated or with settings', () => {
    const inFile = Object.values(MechanicalReason).map((reason) => ({
      reason,
      found: refTo(symbolAt(`src/${reason}.ts`, 'other')).setAside,
    }));

    expect(inFile.filter(({ found }) => found !== undefined)).toEqual([
      { reason: MechanicalReason.generated, found: MechanicalReason.generated },
      { reason: MechanicalReason.config, found: MechanicalReason.config },
    ]);
    expect(refTo({ ...between, filePath: 'src/generated.ts', repoId: 'other' }).setAside).toBe(
      undefined,
    );
  });

  it('is unchanged only when its line is known and its file is not set aside', () => {
    const code = refTo(between);

    expect(isUnchanged(code)).toBe(true);
    expect(isUnchanged({ ...code, setAside: MechanicalReason.generated })).toBe(false);
    expect(isUnchanged(refTo(pay))).toBe(false);
    expect(isUnchanged(refTo(symbolAt('src/other.ts', 'other')))).toBe(false);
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
