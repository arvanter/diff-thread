import type { JSX, KeyboardEvent } from 'react';
import { isSecondPress, keepFocusOnSecondPress } from './second-press.js';
import styles from './round-button.module.css';

export const RoundSign = { plus: 'plus', minus: 'minus' } as const;

export type RoundSign = (typeof RoundSign)[keyof typeof RoundSign];

const SIGN_LINES: Readonly<Record<RoundSign, string>> = {
  [RoundSign.plus]: 'M1 6h10M6 1v10',
  [RoundSign.minus]: 'M1 6h10',
};

/** A browser presses a button again and again while this key is held. */
function pressOnceWhileHeld(event: KeyboardEvent): void {
  if (event.repeat && event.key === 'Enter') {
    event.preventDefault();
  }
}

interface RoundButtonProps {
  id: string;
  sign: RoundSign;
  /** Also shown while the mouse rests on it. */
  name: string;
  /** Of its corner, in the nearest part around it that is positioned. */
  place: { left: number; top: number };
  onPress: () => void;
  onFocus: (button: Element) => void;
}

/** Lies over the edge of what it belongs to. */
export const RoundButton = ({
  id,
  sign,
  name,
  place: { left, top },
  onPress,
  onFocus,
}: RoundButtonProps): JSX.Element => (
  <button
    type="button"
    id={id}
    className={styles.round}
    style={{ left, top }}
    aria-label={name}
    title={name}
    onMouseDown={keepFocusOnSecondPress}
    onKeyDown={pressOnceWhileHeld}
    onClick={(event) => {
      if (!isSecondPress(event)) {
        onPress();
      }
    }}
    onFocus={({ currentTarget }) => {
      onFocus(currentTarget);
    }}
  >
    <svg aria-hidden="true" viewBox="0 0 12 12" className={styles.sign} data-sign={sign}>
      <path d={SIGN_LINES[sign]} />
    </svg>
  </button>
);
