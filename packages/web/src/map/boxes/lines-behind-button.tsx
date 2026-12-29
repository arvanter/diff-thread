import type { ComponentProps, JSX } from 'react';
import { ListButton } from '../../code/panel-button.js';
import { amount } from '../../text/amounts.js';
import { RoomForWords } from '../../ui/tool.js';
import { useIsPanelBelow } from '../panel-below.js';
import type { LinesBehind } from './lines-behind.js';
import styles from './lines-behind-button.module.css';

interface LinesBehindButtonProps
  extends Pick<ComponentProps<typeof ListButton>, 'memory'>, Pick<LinesBehind, 'count'> {
  isOnMap: boolean;
}

const nameWith = (count: number): string =>
  amount(count, 'line behind boxes', 'lines behind boxes');

const MOST_WITHOUT_MOVING = 99;

/** The place of the button above the map while there is none, so that nothing moves when it comes with a box. */
export const RoomForLinesBehind = (): JSX.Element | null =>
  useIsPanelBelow() ? <RoomForWords>{nameWith(MOST_WITHOUT_MOVING)}</RoomForWords> : null;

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

  const button = <ListButton memory={memory}>{nameWith(count)}</ListButton>;

  return isOnMap ? <div className={styles.corner}>{button}</div> : button;
};
