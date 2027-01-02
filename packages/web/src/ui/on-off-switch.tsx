import type { JSX } from 'react';
import styles from './on-off-switch.module.css';

interface OnOffSwitchProps {
  children: string;
  isOn: boolean;
  onPress: () => void;
}

export const OnOffSwitch = ({ children, isOn, onPress }: OnOffSwitchProps): JSX.Element => (
  <button
    type="button"
    role="switch"
    aria-checked={isOn}
    className={styles.switch}
    onClick={onPress}
  >
    {children}
    <span className={styles.track}>
      <span className={styles.knob} />
    </span>
  </button>
);
