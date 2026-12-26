import { FactKind } from '@diffthread/core/types';
import { amountOfLines, listOf } from '../text/amounts.js';
import { nameInWords } from '../text/code-words.js';
import { WARNING_KINDS } from '../model/facts.js';
import type { MapLink, MapNode } from '../model/story-tree.js';
import { FACT_WORDS } from '../text/words.js';
import { CardMode, RowKind, cardText, factRows, type CardRow } from './card-text.js';

interface LabelOptions {
  mode: CardMode;
  shownFact: FactKind | undefined;
  isReviewed: boolean;
  /** From this card, while they are drawn. */
  otherLinks: readonly MapLink[];
}

function rowWords(row: CardRow): string {
  switch (row.kind) {
    case RowKind.place:
      return row.place.whole;
    case RowKind.change:
      return `${row.words}, ${amountOfLines(row.lines)}`;
    case RowKind.words:
    case RowKind.fact:
      return row.words;
    case RowKind.warning:
      return row.gap === undefined ? row.words : `${row.words} ${row.gap.whole}`;
  }
}

function factsInWords(node: MapNode, shownFact: FactKind | undefined): string[] {
  return node.notes.facts.flatMap((fact) => {
    if (fact.kind === shownFact || fact.kind === FactKind.circularDependency) {
      return factRows(node, fact).map(rowWords);
    }

    return WARNING_KINDS.includes(fact.kind) ? [FACT_WORDS[fact.kind].title] : [];
  });
}

function readFrom({ from, isOldUse }: MapNode): string[] {
  if (from === undefined) {
    return [];
  }

  const words = `read from ${nameInWords(from.code.symbol)}`;

  return isOldUse ? [words, 'which used it in the old code'] : [words];
}

function otherUses(links: readonly MapLink[]): string[] {
  const namesOf = (isOldUse: boolean): string =>
    listOf(
      links
        .filter((link) => link.isOldUse === isOldUse)
        .map(({ to }) => nameInWords(to.code.symbol)),
    );
  const [uses, used] = [namesOf(false), namesOf(true)];

  return [
    ...(uses === '' ? [] : [`also uses ${uses}`]),
    ...(used === '' ? [] : [`also used ${used} in the old code`]),
  ];
}

export function cardLabel(
  node: MapNode,
  { mode, shownFact, isReviewed, otherLinks }: LabelOptions,
): string {
  const { rows } = cardText(node, mode);
  const facts =
    mode === CardMode.compact
      ? [
          ...rows.filter(({ kind }) => kind !== RowKind.warning).map(rowWords),
          ...factsInWords(node, shownFact),
        ]
      : rows.map(rowWords);

  return [
    nameInWords(node.code.symbol),
    ...(isReviewed ? ['reviewed'] : []),
    ...facts,
    ...readFrom(node),
    ...otherUses(otherLinks),
  ].join(', ');
}
