import type { JSX, ReactNode } from 'react';
import { numberInWords } from '../../text/amounts.js';
import { visible } from '../../text/visible.js';
import { BoxKind, GroupFrame, PLAIN, type FrameLook } from '../../ui/frame.js';
import { isSecondPress, keepFocusOnSecondPress } from '../../ui/second-press.js';
import { STROKE } from '../../ui/values.js';
import type { CardMode } from '../card-text.js';
import type { FileActions } from './file-button.js';
import type { PlacedFile } from './group-layout.js';
import { fileLabel, kindOfFile } from './group-text.js';
import { NameInBox } from './name-in-box.js';
import { WarningCount } from './warning-count.js';
import styles from './opened-file.module.css';

interface OpenedFileProps extends FileActions {
  /** Goes to its title, which gets the focus. */
  id: string;
  file: PlacedFile;
  mode: CardMode;
  look?: FrameLook;
  /** Such as the glow of a picked card. It is cut off at the edge of the file. */
  behind?: ReactNode;
  /** Its cards, whose places count from its corner. */
  children: ReactNode;
}

/** Stands in the frame of its group, inside the line of that. */
export const OpenedFile = ({
  id,
  file: { file, name, x, y, width, height },
  mode,
  look = PLAIN,
  behind,
  children,
  onPress,
  onFocus,
}: OpenedFileProps): JSX.Element => {
  const path = visible(file.path);
  const kind = kindOfFile(file);

  return (
    <GroupFrame
      kind={BoxKind.file}
      holds={kind}
      id={undefined}
      name={`File ${path}`}
      place={{ left: x - STROKE.frame, top: y - STROKE.frame, width, height }}
      look={look}
    >
      {behind === undefined ? null : (
        <div aria-hidden="true" className={styles.behind} data-is-behind>
          {behind}
        </div>
      )}
      <div className={styles.strip}>
        <button
          type="button"
          id={id}
          className={styles.title}
          aria-label={fileLabel(file, mode, look)}
          onMouseDown={keepFocusOnSecondPress}
          onClick={(event) => {
            if (!isSecondPress(event)) {
              onPress(file);
            }
          }}
          onFocus={({ currentTarget }) => {
            onFocus(file, currentTarget);
          }}
        >
          <NameInBox name={{ shown: name, whole: path }} kind={kind} state={look.state} />
        </button>
        <span aria-hidden="true" className={styles.end}>
          {numberInWords(file.cards.length)}
          <WarningCount count={file.cardsWithWarning} isNumberShown={false} />
        </span>
      </div>
      {children}
    </GroupFrame>
  );
};
