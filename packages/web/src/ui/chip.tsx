import type { JSX, ReactNode } from 'react';
import styles from './chip.module.css';

export const ChipKind = {
  fact: 'fact',
  warning: 'warning',
} as const;

export type ChipKind = (typeof ChipKind)[keyof typeof ChipKind];

interface ChipProps {
  children: ReactNode;
  kind: ChipKind;
  /** Whether what holds it is a list. */
  isItem?: boolean;
}

export const Chip = ({ children, kind, isItem = false }: ChipProps): JSX.Element =>
  isItem ? (
    <li className={styles.chip} data-chip={kind}>
      {children}
    </li>
  ) : (
    <span className={styles.chip} data-chip={kind}>
      {children}
    </span>
  );

interface ChipButtonProps {
  children: ReactNode;
  name: string;
  /** Where the map counted it to be, in the nearest part around it that is positioned. The padding is the row that it lies over. */
  style: { left: number; top: number; width: number; height: number; paddingTop: number };
  /** A second press doesn’t let go of it, so it isn’t read out as pressed. */
  isOn: boolean;
  isDimmed: boolean;
  onPress: () => void;
  onFocus: (button: Element) => void;
}

/** Lies over a chip on a card, which is a button itself. What it holds is written out below that chip. */
export const ChipButton = ({
  children,
  name,
  style,
  isOn,
  isDimmed,
  onPress,
  onFocus,
}: ChipButtonProps): JSX.Element => (
  <button
    type="button"
    className={styles.button}
    style={style}
    data-is-dimmed={isDimmed}
    aria-label={name}
    aria-current={isOn ? true : undefined}
    onClick={onPress}
    onFocus={({ currentTarget }) => {
      onFocus(currentTarget);
    }}
  >
    {children}
  </button>
);
