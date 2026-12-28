import type { ComponentProps, JSX } from 'react';
import { ListButton } from '../../code/panel-button.js';
import { amount } from '../../text/amounts.js';
import { useIsPanelBelow } from '../panel-below.js';
import type { LinesBehind } from './lines-behind.js';
import styles from './lines-behind-button.module.css';

interface LinesBehindButtonProps
  extends Pick<ComponentProps<typeof ListButton>, 'memory'>, Pick<LinesBehind, 'count'> {
  isOnMap: boolean;
}

/** Given to both of its places, and drawn in one of them. */
export const LinesBehindButton = ({
  memory,
  count,
  isOnMap,
}: LinesBehindButtonProps): JSX.Element | null => {
  const isPanelBelow = useIsPanelBelow();

  if (isOnMap === isPanelBelow) {
    return null;
  }

  const button = (
    <ListButton memory={memory}>
      {amount(count, 'line behind boxes', 'lines behind boxes')}
    </ListButton>
  );

  return isOnMap ? <div className={styles.corner}>{button}</div> : button;
};
