import type { JSX } from 'react';
import type { GroupFile } from '../../model/file-groups.js';
import { numberInWords } from '../../text/amounts.js';
import { visible } from '../../text/visible.js';
import { CardFrame, CardKind, FrameState, PLAIN, type FrameLook } from '../../ui/frame.js';
import { LineCounts } from '../../ui/line-counts.js';
import { STROKE } from '../../ui/values.js';
import { CardMode } from '../card-text.js';
import { Cut } from '../cut.js';
import { LineEnd } from '../pick/line-end.js';
import type { PlacedFile } from './group-layout.js';
import { cardCount, fileLabel } from './group-text.js';
import { WarningCount } from './warning-count.js';
import styles from './file-button.module.css';

function kindOf({ isRemoved, isUnchanged }: GroupFile): CardKind {
  if (isRemoved) {
    return CardKind.removed;
  }

  return isUnchanged ? CardKind.unchanged : CardKind.changed;
}

const CompactNumbers = ({ file }: { file: GroupFile }): JSX.Element => (
  <span className={styles.end}>
    <span className={styles.cards}>{numberInWords(file.cards.length)}</span>
    <WarningCount count={file.cardsWithWarning} isNumberShown={false} />
  </span>
);

const DetailedNumbers = ({ file }: { file: GroupFile }): JSX.Element => (
  <span className={styles.row}>
    <span className={styles.cards}>{cardCount(file)}</span>
    {file.isUnchanged ? null : <LineCounts lines={file.lines} />}
    <span className={styles.end}>
      <WarningCount count={file.cardsWithWarning} isNumberShown />
    </span>
  </span>
);

export interface FileActions {
  onPress: (file: GroupFile) => void;
  onFocus: (file: GroupFile, button: Element) => void;
}

interface FileButtonProps extends FileActions {
  id: string;
  file: PlacedFile;
  mode: CardMode;
  /** Whether the panel shows code of it. */
  isOpen: boolean;
  look?: FrameLook;
}

/** Stands in the frame of its group, inside the line of that. */
export const FileButton = ({
  id,
  file: { file, name, x, y, width, height },
  mode,
  isOpen,
  look = PLAIN,
  onPress,
  onFocus,
}: FileButtonProps): JSX.Element => (
  <CardFrame
    id={id}
    name={fileLabel(file, mode, look)}
    kind={kindOf(file)}
    place={{ left: x - STROKE.frame, top: y - STROKE.frame, width, height }}
    hasFact={undefined}
    isOnPath={undefined}
    isOpen={isOpen}
    describedBy={undefined}
    look={look}
    onPress={() => {
      onPress(file);
    }}
    onFocus={(button) => {
      onFocus(file, button);
    }}
  >
    <span aria-hidden="true" className={styles.face}>
      <span className={styles.row}>
        <span className={styles.name}>
          <Cut text={{ shown: name, whole: visible(file.path) }} />
        </span>
        {mode === CardMode.compact ? <CompactNumbers file={file} /> : null}
      </span>
      {mode === CardMode.detailed ? <DetailedNumbers file={file} /> : null}
    </span>
    {look.state === FrameState.lit ? <LineEnd way={look.way} /> : null}
  </CardFrame>
);
