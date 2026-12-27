import { useId, useLayoutEffect, useRef, type JSX } from 'react';
import { codeKey, type CodeRef } from '../model/code-refs.js';
import type { GroupFile } from '../model/file-groups.js';
import { fileName } from '../model/names.js';
import type { PlacedCode } from '../model/placed-code.js';
import type { Reviewed } from '../model/reviewed.js';
import { amountOfPieces } from '../text/amounts.js';
import { SourceText } from '../text/source-text.js';
import { PieceRow } from './reading-order.js';
import styles from './pieces-of-file.module.css';

interface PiecesOfFileProps {
  file: Pick<GroupFile, 'path' | 'cards'>;
  openCode: CodeRef;
  reviewed: Reviewed;
  onOpen: (piece: PlacedCode) => void;
}

function bringIntoSight(row: Element, list: Element): void {
  const [inner, outer] = [row.getBoundingClientRect(), list.getBoundingClientRect()];

  list.scrollTop += Math.max(0, inner.bottom - outer.bottom) + Math.min(0, inner.top - outer.top);
}

/** All pieces of code of a file with several, in reading order. */
export const PiecesOfFile = ({
  file: { path, cards },
  openCode,
  reviewed,
  onOpen,
}: PiecesOfFileProps): JSX.Element => {
  const titleId = useId();
  const listRef = useRef<HTMLOListElement>(null);
  const pressedRef = useRef<PlacedCode>(undefined);
  const openPiece = cards.find(({ node }) => codeKey(node.code) === codeKey(openCode));

  useLayoutEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector('[aria-current="true"]');

    if (list && row && pressedRef.current !== openPiece) {
      bringIntoSight(row, list);
    }
  }, [openPiece]);

  return (
    <div role="group" aria-labelledby={titleId} className={styles.pieces}>
      <p id={titleId} className={styles.title}>
        {amountOfPieces(cards.length)} in <SourceText>{fileName(path)}</SourceText>
      </p>
      <ol ref={listRef} className={styles.list}>
        {cards.map((placed) => {
          const { code } = placed.node;

          return (
            <li key={placed.order}>
              <PieceRow
                code={code}
                isReviewed={code.piece !== undefined && reviewed.has(code.piece)}
                isOpen={placed === openPiece}
                onOpen={() => {
                  pressedRef.current = placed;
                  onOpen(placed);
                }}
              />
            </li>
          );
        })}
      </ol>
    </div>
  );
};
