import type { Dispatch, JSX, SetStateAction } from 'react';
import type { DirectCount } from '../model/pick-counts.js';
import { numberInWords } from '../text/amounts.js';
import { TextWithNames } from '../text/code-text.js';
import { nameOrPath, plainWords } from '../text/code-words.js';
import { IconButton } from '../ui/icon-button.js';
import { Icon, IconSign } from '../ui/icons.js';
import type { PickOnGroups } from './boxes/pick-on-groups.js';
import { MAP_ID, STATUS_ID, clearPicked, type MapState } from './map-state.js';
import type { PickText } from './pick/pick-text.js';
import styles from './pick-chip.module.css';

/** The numbers beside it say what its words do, which only a screen reader gets then. */
const Words = ({ label, after, counts }: PickText): JSX.Element => (
  <>
    {label.map((part, index) =>
      typeof part === 'string' ? (
        <span key={index} className={counts === undefined ? styles.words : 'visually-hidden'}>
          {part}
        </span>
      ) : (
        <span key={index} className={styles.name} title={nameOrPath(part)}>
          <TextWithNames words={[part]} />
        </span>
      ),
    )}
    {after === undefined ? null : <span className="visually-hidden">. {after}</span>}
  </>
);

interface CountProps {
  sign: typeof IconSign.in | typeof IconSign.out;
  count: DirectCount;
}

/** `5+` when there may be more. */
const Count = ({
  sign,
  count: { pieces, isAtLeast, hasCodeWithoutCard },
}: CountProps): JSX.Element => (
  <span className={styles.count} data-pick-count={sign}>
    <Icon sign={sign} />
    {numberInWords(pieces)}
    {isAtLeast || hasCodeWithoutCard ? '+' : ''}
  </span>
);

const Counts = ({ label, after, counts }: PickText): JSX.Element | null =>
  counts === undefined ? null : (
    <span
      aria-hidden="true"
      className={styles.counts}
      title={[plainWords(label), after].filter((words) => words !== undefined).join('. ')}
    >
      <Count sign={IconSign.in} count={counts.usedBy} />{' '}
      <Count sign={IconSign.out} count={counts.uses} />
    </span>
  );

interface PickChipProps {
  pick: PickOnGroups | undefined;
  change: Dispatch<SetStateAction<MapState>>;
}

/** What is picked on the map with boxes of files, how much is linked with it, and how to let go of it. */
export const PickChip = ({ pick, change }: PickChipProps): JSX.Element => (
  <div className={styles.pick}>
    {pick === undefined ? <span className={styles.nothing}>Nothing selected</span> : null}
    <div className={styles.chip} data-has-pick={pick !== undefined}>
      <p id={STATUS_ID} role="status" className={styles.label}>
        {pick === undefined ? null : <Words {...pick} />}
      </p>
      {pick === undefined ? null : (
        <IconButton
          icon={IconSign.close}
          name="Clear"
          isOnInk
          onPress={() => {
            change(clearPicked);
            document.getElementById(MAP_ID)?.focus({ preventScroll: true });
          }}
        />
      )}
    </div>{' '}
    {pick === undefined ? null : <Counts {...pick} />}
  </div>
);
