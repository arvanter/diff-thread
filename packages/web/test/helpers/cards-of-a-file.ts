import { FactKind } from '@diffthread/core/types';
import { fileGroups, type GroupFile } from '../../src/model/file-groups.js';
import type { PlacedCode } from '../../src/model/placed-code.js';
import { found } from './found.js';
import { madeUpChange } from './made-up-change.js';

const withWarning = ({ node, ...card }: PlacedCode): PlacedCode => ({
  ...card,
  node: { ...node, notes: { facts: [{ kind: FactKind.gap, count: 1 }], gaps: [] } },
});

const withoutChange = ({ node, ...card }: PlacedCode): PlacedCode => {
  const { piece: _piece, ...code } = node.code;

  return { ...card, node: { ...node, code: { ...code, place: { ...code.place, line: 1 } } } };
};

/** One letter for each card: `c` is changed code and `u` is not; a capital has a warning. */
export function fileOfCards(cards: string): GroupFile {
  const letters = cards.split('');
  const { codes } = madeUpChange(letters.map((_, i) => `any/card${String(i)}`));
  const made = codes.map((code, i) => {
    const letter = letters[i] ?? '';
    const card = letter.toLowerCase() === 'u' ? withoutChange(code) : code;

    return letter === letter.toUpperCase() ? withWarning(card) : card;
  });

  return found(fileGroups(made, []).flatMap(({ files }) => files)[0]);
}
