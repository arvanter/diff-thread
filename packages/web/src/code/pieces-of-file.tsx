import { useId, useLayoutEffect, useRef, type JSX, type RefObject } from 'react';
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
  /** Another one each time that something is opened, the same piece included. */
  opening: object;
  reviewed: Reviewed;
  onOpen: (piece: PlacedCode) => void;
}

function openRowIn(list: Element): Element | null {
  return list.querySelector('[aria-current="true"]');
}

/** A row that is higher than the list shows its start. */
function bringIntoSight(row: Element, list: Element): void {
  const [inner, outer] = [row.getBoundingClientRect(), list.getBoundingClientRect()];

  list.scrollTop += Math.min(Math.max(0, inner.bottom - outer.bottom), inner.top - outer.top);
}

function isInSight(row: Element, list: Element): boolean {
  const [inner, outer] = [row.getBoundingClientRect(), list.getBoundingClientRect()];

  return inner.bottom > outer.top && inner.top < outer.bottom;
}

/** Also in another size of the list, unless the reader had scrolled the row out of sight. */
function useOpenRowInSight(
  listRef: RefObject<HTMLOListElement | null>,
  opening: object,
): { leaveNext: () => void } {
  const isLeftRef = useRef(false);
  const wasInSightRef = useRef(true);

  useLayoutEffect(() => {
    const list = listRef.current;
    const row = list && openRowIn(list);

    if (row && !isLeftRef.current) {
      bringIntoSight(row, list);
    }

    isLeftRef.current = false;
    wasInSightRef.current = true;
  }, [listRef, opening]);

  useLayoutEffect(() => {
    const list = listRef.current;

    if (list === null) {
      return undefined;
    }

    let [width, height] = [list.clientWidth, list.clientHeight];

    /** Not when it is the browser that scrolls, since the list has another size. */
    const remember = (): void => {
      const row = openRowIn(list);

      if (list.clientWidth === width && list.clientHeight === height) {
        wasInSightRef.current = row !== null && isInSight(row, list);
      }
    };

    const observer = new ResizeObserver(() => {
      const row = openRowIn(list);

      [width, height] = [list.clientWidth, list.clientHeight];

      if (row && wasInSightRef.current) {
        bringIntoSight(row, list);
      }
    });

    observer.observe(list);
    list.addEventListener('scroll', remember, { passive: true });

    return () => {
      observer.disconnect();
      list.removeEventListener('scroll', remember);
    };
  }, [listRef]);

  return {
    leaveNext: () => {
      isLeftRef.current = true;
    },
  };
}

/** All pieces of code of a file with several, in reading order. */
export const PiecesOfFile = ({
  file: { path, cards },
  openCode,
  opening,
  reviewed,
  onOpen,
}: PiecesOfFileProps): JSX.Element => {
  const titleId = useId();
  const listRef = useRef<HTMLOListElement>(null);
  const { leaveNext } = useOpenRowInSight(listRef, opening);
  const openPiece = cards.find(({ node }) => codeKey(node.code) === codeKey(openCode));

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
                  leaveNext();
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
