import type { JSX, Ref } from 'react';
import { Icon, IconSign } from './icons.js';
import { isSecondPress, keepFocusOnSecondPress, pressOnceWhileHeld } from './second-press.js';
import styles from './check-box.module.css';

export const Checked = { none: 'none', some: 'some', all: 'all' } as const;

export type Checked = (typeof Checked)[keyof typeof Checked];

const PRESSED = { [Checked.none]: false, [Checked.some]: 'mixed', [Checked.all]: true } as const;

const BoxOfCheck = ({ checked }: { checked: Checked }): JSX.Element => (
  <span aria-hidden="true" className={styles.box} data-checked={checked}>
    {checked === Checked.none ? null : (
      <Icon sign={checked === Checked.all ? IconSign.tick : IconSign.some} />
    )}
  </span>
);

/** Each state that it can have, for a legend. */
export const CheckBoxSamples = (): JSX.Element => (
  <span className={styles.samples}>
    {Object.values(Checked).map((checked) => (
      <BoxOfCheck key={checked} checked={checked} />
    ))}
  </span>
);

interface CheckBoxProps {
  id?: string;
  /** The name of what it marks. Without it the word “Reviewed” stands beside the box. */
  of?: string;
  checked: Checked;
  /** Of its corner, in the nearest part around it that is positioned. */
  place?: Partial<Record<'left' | 'top', number>>;
  /** The id of what says more about it. */
  describedBy?: string;
  onPress: () => void;
  onFocus?: (button: Element) => void;
  ref?: Ref<HTMLButtonElement>;
}

/** Marks code as reviewed. A press on it is for nothing that lies behind it. */
export const CheckBox = ({
  id,
  of,
  checked,
  place: { left, top } = {},
  describedBy,
  onPress,
  onFocus,
  ref,
}: CheckBoxProps): JSX.Element => (
  <button
    ref={ref}
    type="button"
    id={id}
    className={styles.area}
    style={{ left, top }}
    data-is-placed={left === undefined ? undefined : true}
    data-is-check-box
    aria-label={of === undefined ? undefined : `Reviewed: ${of}`}
    aria-pressed={PRESSED[checked]}
    aria-describedby={describedBy}
    onMouseDown={keepFocusOnSecondPress}
    onKeyDown={pressOnceWhileHeld}
    onClick={(event) => {
      event.stopPropagation();

      if (!isSecondPress(event)) {
        onPress();
      }
    }}
    onFocus={({ currentTarget }) => {
      onFocus?.(currentTarget);
    }}
  >
    <BoxOfCheck checked={checked} />
    {of === undefined ? 'Reviewed' : null}
  </button>
);
