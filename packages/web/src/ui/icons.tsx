import type { JSX } from 'react';
import styles from './icons.module.css';

export const IconSign = {
  back: 'back',
  next: 'next',
  tick: 'tick',
  some: 'some',
  editor: 'editor',
  list: 'list',
  full: 'full',
  notFull: 'notFull',
  close: 'close',
  panel: 'panel',
  view: 'view',
  down: 'down',
  wayBack: 'wayBack',
  in: 'in',
  out: 'out',
  oneColumn: 'oneColumn',
  twoColumns: 'twoColumns',
} as const;

export type IconSign = (typeof IconSign)[keyof typeof IconSign];

/** Drawn 16 wide and high. */
const LINES: Readonly<Record<IconSign, string>> = {
  [IconSign.back]: 'M13 8H3M7 4 3 8l4 4',
  [IconSign.next]: 'M3 8h10M9 4l4 4-4 4',
  [IconSign.tick]: 'm3 8.5 3.5 3.5L13 4.5',
  [IconSign.some]: 'M4 8h8',
  [IconSign.editor]: 'M5 4 1.5 8 5 12M11 4l3.5 4-3.5 4M9.5 2.5l-3 11',
  [IconSign.list]: 'M6 4h8M6 8h8M6 12h8M2 4h.5M2 8h.5M2 12h.5',
  [IconSign.full]: 'M9.5 2.5h4v4M13.5 2.5 9 7M6.5 13.5h-4v-4M2.5 13.5 7 9',
  [IconSign.notFull]: 'M13 7H9V3M9 7l4.5-4.5M3 9h4v4M7 9l-4.5 4.5',
  [IconSign.close]: 'm3.5 3.5 9 9M12.5 3.5l-9 9',
  [IconSign.panel]: 'M2 3h12v10H2zM9.5 3v10',
  [IconSign.view]: 'M2 5h4M10 5h4M6 3v4h4V3zM2 11h7M13 11h1M9 9v4h4V9z',
  [IconSign.down]: 'm4 6 4 4 4-4',
  [IconSign.wayBack]: 'M6 3 2.5 6.5 6 10M2.5 6.5H10a3.5 3.5 0 0 1 0 7H7',
  [IconSign.in]: 'M1.5 8h7M5.5 5l3 3-3 3M11 4h3v8h-3z',
  [IconSign.out]: 'M2 4h3v8H2zM7.5 8h7M11.5 5l3 3-3 3',
  [IconSign.oneColumn]: 'M2 3h12v10H2zM5 6h6M5 8h6M5 10h4',
  [IconSign.twoColumns]: 'M2 3h12v10H2zM8 3v10',
};

/** In the color of the words around it, which say what it means to a screen reader. */
export const Icon = ({ sign }: { sign: IconSign }): JSX.Element => (
  <svg aria-hidden="true" viewBox="0 0 16 16" className={styles.icon} data-icon={sign}>
    <path d={LINES[sign]} />
  </svg>
);
