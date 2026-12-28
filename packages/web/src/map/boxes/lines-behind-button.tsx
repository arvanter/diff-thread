import type { ComponentProps, JSX } from 'react';
import { ListButton } from '../../code/panel-button.js';
import { amount } from '../../text/amounts.js';
import type { LinesBehind } from './lines-behind.js';
import styles from './lines-behind-button.module.css';

type LinesBehindButtonProps = Pick<ComponentProps<typeof ListButton>, 'memory'> &
  Pick<LinesBehind, 'count'>;

export const LinesBehindButton = ({ memory, count }: LinesBehindButtonProps): JSX.Element => (
  <div className={styles.corner}>
    <ListButton memory={memory}>
      {amount(count, 'line behind boxes', 'lines behind boxes')}
    </ListButton>
  </div>
);
