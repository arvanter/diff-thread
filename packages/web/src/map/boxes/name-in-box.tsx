import type { JSX } from 'react';
import type { CardKind, FrameState } from '../../ui/frame.js';
import type { CutText } from '../fit-text.js';
import { Cut } from '../cut.js';
import styles from './name-in-box.module.css';

interface NameInBoxProps {
  /** Before the name, such as “template of”. */
  part?: string;
  name: CutText;
  kind: CardKind;
  state: FrameState;
}

/** Of a card in an opened file, and of that file. */
export const NameInBox = ({ part, name, kind, state }: NameInBoxProps): JSX.Element => (
  <span className={styles.name} data-name-of={kind} data-state={state}>
    {part === undefined ? null : <span className={styles.part}>{part} </span>}
    <Cut text={name} />
  </span>
);
