import { FactKind, MechanicalReason, type SymbolId } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import {
  DetailKind,
  cardInBox,
  cardWidth,
  type CardInBox,
} from '../../../src/map/boxes/card-in-box.js';
import { CardMode } from '../../../src/map/card-text.js';
import { userCounts } from '../../../src/model/card-links.js';
import type { CardNotes } from '../../../src/model/card-notes.js';
import { codeOf, type CodeRef } from '../../../src/model/code-refs.js';
import type { PlacedCode } from '../../../src/model/placed-code.js';
import { storiesOf } from '../../../src/model/stories.js';
import { MapNodeKind } from '../../../src/model/story-tree.js';
import { CardKind } from '../../../src/ui/frame.js';
import { codeAt, madeUpChange } from '../../helpers/made-up-change.js';
import {
  added,
  hunkOf,
  modified,
  removed,
  signatureChanged,
  story,
} from '../../helpers/review-package.js';

const FOLDER = codeAt('folders/Folder');
const LONG = codeAt(`folders/${'n'.repeat(40)}`);

function changedAs(change: typeof modified, symbol: SymbolId = FOLDER): CodeRef {
  const [piece] = storiesOf([story(change(symbol, hunkOf(symbol.filePath, 12, 3)))]).flatMap(
    ({ pieces }) => pieces,
  );

  if (piece === undefined) {
    throw new Error('There is no piece');
  }

  return codeOf(piece);
}

const withoutPiece = (more: Partial<CodeRef> = {}): CodeRef => ({
  symbol: FOLDER,
  place: { filePath: FOLDER.filePath, line: 1, isOldCode: false },
  ...more,
});

const EVERY_MARK: CardNotes = {
  facts: [
    FactKind.callersNotUpdated,
    FactKind.circularDependency,
    FactKind.gap,
    FactKind.noChangedTest,
    FactKind.widelyUsed,
  ].map((kind) => ({ kind, count: 1 })),
  gaps: ['this.one()', 'this.two()', 'this.three()'],
};

const GAP = { facts: [{ kind: FactKind.gap, count: 1 }], gaps: ['this.one()'] };

function cardFor(code: CodeRef, notes: CardNotes = { facts: [], gaps: [] }, users = 0): CardInBox {
  const isChanged = code.piece !== undefined;
  const card: PlacedCode = {
    node: {
      id: '1-0',
      kind: isChanged ? MapNodeKind.changed : MapNodeKind.unchanged,
      code,
      notes,
      isOldUse: false,
      column: 0,
      row: 0,
    },
    story: 1,
    ids: ['1-0'],
    order: 0,
    filePath: code.place.filePath,
  };

  return cardInBox(card, () => users);
}

const secondRow = ({ details }: CardInBox): string[] =>
  details.map((detail) =>
    detail.kind === DetailKind.lines
      ? `+${String(detail.lines.added)} −${String(detail.lines.removed)}`
      : detail.words,
  );

const widthsOf = (card: CardInBox): number[] =>
  [CardMode.compact, CardMode.detailed].map((mode) => Number(cardWidth(card, mode).toFixed(2)));

describe('what a card in an opened box says', () => {
  it.each([
    ['function, changed', modified, CardKind.changed],
    ['function, added', added, CardKind.changed],
    ['function, removed', removed, CardKind.removed],
    ['function, signature changed', signatureChanged, CardKind.changed],
  ])('is the kind of code, how it changed and its lines: %s', (words, change, kind) => {
    const card = cardFor(changedAs(change));

    expect(card.kind).toBe(kind);
    expect(secondRow(card)).toEqual([words, '+12 −3']);
  });

  it.each([
    ['unchanged code', withoutPiece()],
    ['in a changed settings file', withoutPiece({ setAside: MechanicalReason.config })],
    ['in a changed generated file', withoutPiece({ setAside: MechanicalReason.generated })],
    [
      'not listed as removed',
      withoutPiece({ place: { filePath: FOLDER.filePath, isOldCode: true } }),
    ],
  ])('is only what it is for code that no story shows: %s', (words, code) => {
    const card = cardFor(code);

    expect(card.kind).toBe(CardKind.unchanged);
    expect(secondRow(card)).toEqual([words]);
  });

  it('is its name, with the part before it, and the end of a long one cut', () => {
    const titleOf = (symbol: SymbolId): CardInBox['title'] =>
      cardFor(changedAs(modified, symbol)).title;

    expect(titleOf(FOLDER)).toEqual({ name: { shown: 'Folder', whole: 'Folder' } });
    expect(titleOf(codeAt('box/Box.<template>'))).toEqual({
      part: 'template of',
      name: { shown: 'Box', whole: 'Box' },
    });
    expect(titleOf(LONG)).toEqual({
      name: { shown: `${'n'.repeat(33)}…`, whole: 'n'.repeat(40) },
    });
  });

  it('is by how many it is used, after its lines, and nothing when no card uses it', () => {
    const usedBy = (users: number): string[] =>
      secondRow(cardFor(changedAs(modified), undefined, users)).slice(2);

    expect([0, 1, 4].map(usedBy)).toEqual([[], ['referenced by 1'], ['referenced by 4']]);
  });

  it('is a short word for each mark, in the order of the marks, and none for widely used code', () => {
    const card = cardFor(changedAs(modified), EVERY_MARK, 4);

    expect(card.hasWarning).toBe(true);
    expect(secondRow(card).slice(2)).toEqual([
      'referenced by 4',
      'callers not updated',
      'circular',
      '3 gaps',
      'no changed test',
    ]);
  });

  it('counts the texts of a gap, and no less than the mark itself', () => {
    const gapsOf = (gaps: string[]): string[] =>
      secondRow(cardFor(changedAs(modified), { ...GAP, gaps })).slice(2);

    expect(gapsOf(['this.one()'])).toEqual(['1 gap']);
    expect(gapsOf([])).toEqual(['1 gap']);
  });

  it('has no warning for a missing test or for widely used code', () => {
    const facts = [FactKind.noChangedTest, FactKind.widelyUsed].map((kind) => ({ kind, count: 1 }));

    expect(cardFor(changedAs(modified), { facts, gaps: [] }).hasWarning).toBe(false);
  });

  it('leaves out users that have no card, also for widely used code', () => {
    const { codes, links } = madeUpChange(['a/a'], 'none/x > a/a', 'none/y > a/a');
    const facts = [{ kind: FactKind.widelyUsed, count: 1, users: 24 }];
    const [card, ...others] = codes.map(({ node, ...code }) =>
      cardInBox({ ...code, node: { ...node, notes: { facts, gaps: [] } } }, userCounts(links)),
    );

    expect(others).toEqual([]);
    expect(card?.details.filter(({ kind }) => kind === DetailKind.words)).toHaveLength(1);
  });
});

describe('the width of a card in an opened box, compact and detailed', () => {
  it('has room for its name, and for a check box where the code changed', () => {
    expect(widthsOf(cardFor(changedAs(modified)))).toEqual([89.14, 204.54]);
    expect(widthsOf(cardFor(changedAs(removed)))).toEqual([89.14, 204.54]);
    expect(widthsOf(cardFor(withoutPiece()))).toEqual([65.14, 115.56]);
  });

  it('has room for a ring, which a detailed card has beside its name in any case', () => {
    expect(widthsOf(cardFor(changedAs(modified), GAP))).toEqual([105.14, 245.24]);
  });

  it('has room for each word of the second row', () => {
    expect(widthsOf(cardFor(changedAs(modified), undefined, 4))[1]).toBe(310.64);
    expect(widthsOf(cardFor(changedAs(modified), EVERY_MARK, 4))[1]).toBe(656.56);
  });

  it('is that of the name where this is wider than the second row', () => {
    expect(widthsOf(cardFor(changedAs(modified, LONG)))).toEqual([318.46, 334.46]);
  });

  it('counts the part before a name, and two places for a wide letter', () => {
    const widthFor = (name: string): number | undefined =>
      widthsOf(cardFor(changedAs(modified, codeAt(`any/${name}`))))[0];

    expect(widthFor('Box.<template>')).toBe(162.85);
    expect(widthFor('設定')).toBe(72.76);
  });
});
