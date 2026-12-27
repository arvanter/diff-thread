import { codeKey, isRemoved, type CodeRef } from './code-refs.js';
import { lookupBy, uniqueBy } from './collections.js';
import { MapNodeKind, type MapNode, type StoryTree } from './story-tree.js';

export interface PlacedCode {
  node: MapNode;
  /** The number of the story whose card for the code this is; the first one that has one. */
  story: number;
  /** The ids of the cards for the code in all stories. */
  ids: string[];
  /** Its place in the reading order, from 0. */
  order: number;
  /**
   * Where the code is now, also when only lines of an old file are left to show of its change. For
   * removed code, where it was: in a renamed file that is the old path.
   */
  filePath: string;
}

function filePathOf(code: CodeRef): string {
  const { piece, place, symbol } = code;
  const isMoved = !isRemoved(code) && piece?.change.oldFilePath === place.filePath;

  return isMoved ? symbol.filePath : place.filePath;
}

/** Each piece of code with a card once, in the order of the stories. */
export function placedCode(trees: readonly StoryTree[]): PlacedCode[] {
  const cards = trees.flatMap(({ story, nodes }) =>
    nodes
      .filter(({ kind }) => kind !== MapNodeKind.tag)
      .map((node) => ({ node, story: story.number })),
  );
  const cardsOf = lookupBy(cards, ({ node }) => codeKey(node.code));

  return uniqueBy(cards, ({ node }) => codeKey(node.code)).map((card, order) => ({
    ...card,
    ids: cardsOf(codeKey(card.node.code)).map(({ node }) => node.id),
    order,
    filePath: filePathOf(card.node.code),
  }));
}
