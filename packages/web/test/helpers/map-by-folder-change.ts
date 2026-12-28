import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  FactKind,
  Side,
  type ReviewPackage,
  type SymbolChange,
  type SymbolId,
} from '@diffthread/core/types';
import { codeOf, type CodeRef } from '../../src/model/code-refs.js';
import type { Connection } from '../../src/model/connections.js';
import type { PlacedCode } from '../../src/model/placed-code.js';
import { storiesOf } from '../../src/model/stories.js';
import { MapNodeKind } from '../../src/model/story-tree.js';
import {
  call,
  fullStep,
  hunkOf,
  modified,
  packageOf,
  removed,
  story,
  symbolAt,
  unchanged,
  useAt,
} from './review-package.js';

const State = { changed: 'changed', removed: 'removed', unchanged: 'unchanged' } as const;

type State = (typeof State)[keyof typeof State];

type YesOrNo = 0 | 1;

/** Code goes by its number: the pieces from 0, and then the code without a card. */
interface Recorded {
  files: string[];
  /** In reading order, each with the number of its file. */
  pieces: [
    name: string,
    file: number,
    state: State,
    linesAdded: number,
    linesRemoved: number,
    hasWarning: YesOrNo,
  ][];
  withoutCard: number;
  links: [from: number, to: number, isOldUse: YesOrNo][];
}

const { files, pieces, withoutCard, links } = JSON.parse(
  readFileSync(path.join(import.meta.dirname, 'map-by-folder-change.json'), 'utf8'),
) as Recorded;

function unchangedCode(symbol: SymbolId): CodeRef {
  return { symbol, place: { filePath: symbol.filePath, line: 1, isOldCode: false } };
}

const symbolsWithCard = (): SymbolId[] =>
  pieces.map(([name, file]) => symbolAt(files[file] ?? '', name));

const symbolsWithoutCard = (): SymbolId[] =>
  Array.from({ length: withoutCard }, (_, index) =>
    symbolAt('src/without-card.ts', `code${String(index)}`),
  );

function changesOf(symbols: readonly SymbolId[]): [SymbolChange, ...SymbolChange[]] {
  const changes = pieces.flatMap(([, , state, linesAdded, linesRemoved], index) => {
    const symbol = symbols[index];

    if (symbol === undefined || state === State.unchanged) {
      return [];
    }

    const change = state === State.removed ? removed : modified;

    return [change(symbol, hunkOf(symbol.filePath, linesAdded, linesRemoved))];
  });
  const [first, ...rest] = changes;

  if (first === undefined) {
    throw new Error('The recorded change has no changed code.');
  }

  return [first, ...rest];
}

function codeRefs(): CodeRef[] {
  const withCard = symbolsWithCard();
  const [first, ...rest] = changesOf(withCard);
  const shown = storiesOf([story(first, ...rest.map((change) => fullStep(change, 1)))]);
  const pieceOf = new Map(
    shown.flatMap((one) => one.pieces).map((piece) => [piece.change.symbol, piece]),
  );

  return [
    ...withCard.map((symbol) => {
      const piece = pieceOf.get(symbol);

      return piece === undefined ? unchangedCode(symbol) : codeOf(piece);
    }),
    ...symbolsWithoutCard().map(unchangedCode),
  ];
}

/**
 * The change of this repo that brought the map by folder, as the model has it before it sorts the
 * files into groups: each piece of code with a card, and all connections.
 */
export function mapByFolderChange(): { codes: PlacedCode[]; connections: Connection[] } {
  const refs = codeRefs();

  const refAt = (number: number): CodeRef => {
    const ref = refs[number];

    if (ref === undefined) {
      throw new Error(`The recorded change has no code with the number ${String(number)}.`);
    }

    return ref;
  };

  return {
    codes: pieces.map(([, , state, , , hasWarning], order) => {
      const [code, id] = [refAt(order), `1-${String(order)}`];

      return {
        node: {
          id,
          kind: state === State.unchanged ? MapNodeKind.unchanged : MapNodeKind.changed,
          code,
          notes: { facts: hasWarning === 1 ? [{ kind: FactKind.gap, count: 1 }] : [], gaps: [] },
          isOldUse: false,
          column: 0,
          row: order,
        },
        story: 1,
        ids: [id],
        order,
        filePath: code.place.filePath,
      };
    }),
    connections: links.map(([from, to, isOldUse]) => ({
      from: refAt(from),
      to: refAt(to),
      places: [],
      isOldUse: isOldUse === 1,
    })),
  };
}

/** The same change for the whole page: all of it in one story, and without its warnings. */
export function mapByFolderReview(): ReviewPackage {
  const withCard = symbolsWithCard();
  const all = [...withCard, ...symbolsWithoutCard()];
  const [first, ...rest] = changesOf(withCard);
  const isUnchanged = (number: number): boolean =>
    (pieces[number]?.[2] ?? State.unchanged) === State.unchanged;

  return packageOf({
    stories: [story(first, ...rest.map((change) => fullStep(change, 1)))],
    edgeUses: links.flatMap(([from, to, isOldUse]) => {
      const [user, used] = [all[from], all[to]];
      const side = isOldUse === 1 ? Side.base : Side.head;

      return user && used ? [{ edge: call(user, used), uses: [useAt(3, { side })] }] : [];
    }),
    context: {
      symbols: all.filter((_, number) => isUnchanged(number)).map((symbol) => unchanged(symbol, 1)),
      edges: [],
      frontier: [],
    },
  });
}
