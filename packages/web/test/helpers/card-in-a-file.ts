import { FactKind, type SymbolId } from '@diffthread/core/types';
import { cardInBox, type CardInBox } from '../../src/map/boxes/card-in-box.js';
import { fileNames } from '../../src/map/boxes/file-names.js';
import type { PlacedFile } from '../../src/map/boxes/group-layout.js';
import { openedBox } from '../../src/map/boxes/opened-box.js';
import { CardMode } from '../../src/map/card-text.js';
import { userCounts } from '../../src/model/card-links.js';
import type { CardNotes } from '../../src/model/card-notes.js';
import { codeOf, type CodeRef } from '../../src/model/code-refs.js';
import { fileGroups } from '../../src/model/file-groups.js';
import type { PlacedCode } from '../../src/model/placed-code.js';
import { storiesOf } from '../../src/model/stories.js';
import { MapNodeKind } from '../../src/model/story-tree.js';
import { found } from './found.js';
import { madeUpChange } from './made-up-change.js';
import { added, hunkOf, modified, removed, story, symbolAt } from './review-package.js';

export const PATH_OF_CARDS = 'packages/web/src/model/folders.ts';

const CHANGES = { added, modified, removed };

export type CardChange = keyof typeof CHANGES | 'unchanged';

export const EVERY_MARK: CardNotes = {
  facts: [
    FactKind.callersNotUpdated,
    FactKind.circularDependency,
    FactKind.gap,
    FactKind.noChangedTest,
    FactKind.widelyUsed,
  ].map((kind) => ({ kind, count: 1 })),
  gaps: ['this.one()', 'this.two()'],
};

interface MadeUpCard {
  name?: string;
  path?: string;
  change?: CardChange;
  notes?: CardNotes;
  users?: number;
}

function codeWith(symbol: SymbolId, change: CardChange): CodeRef {
  if (change === 'unchanged') {
    return { symbol, place: { filePath: symbol.filePath, line: 1, isOldCode: false } };
  }

  const changed = CHANGES[change](symbol, hunkOf(symbol.filePath, 31, 4));

  return codeOf(found(storiesOf([story(changed)])[0]?.pieces[0]));
}

/** A function called `Folder`, with 31 lines added and 4 removed. */
export function madeUpCard({
  name = 'Folder',
  path = PATH_OF_CARDS,
  change = 'modified',
  notes = { facts: [], gaps: [] },
  users = 0,
}: MadeUpCard = {}): CardInBox {
  const code = codeWith(symbolAt(path, name), change);
  const card: PlacedCode = {
    node: {
      id: '1-0',
      kind: code.piece === undefined ? MapNodeKind.unchanged : MapNodeKind.changed,
      code,
      notes,
      isOldUse: false,
      column: 0,
      row: 0,
    },
    story: 1,
    ids: ['1-0'],
    order: 0,
    filePath: path,
  };

  return cardInBox(card, () => users);
}

/** `send` and `log` of `src/pay.ts`, as an opened box has them. */
export function openedFile(about: Partial<PlacedFile['file']> = {}): PlacedFile {
  const { codes, links } = madeUpChange(['pay/send', 'pay/log'], 'pay/log > pay/send');
  const { files } = openedBox(found(fileGroups(codes, links)[0]), {
    links,
    nameOf: fileNames(['src/pay.ts']),
    usersOf: userCounts(links),
  })(CardMode.compact);
  const placed = found(files[0]);

  return { ...placed, file: { ...placed.file, lines: { added: 31, removed: 4 }, ...about } };
}
