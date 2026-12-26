import type { JSX } from 'react';
import { Dot } from './dot.js';

/** The items of a legend that explain the dots. */
export const DotLegend = (): JSX.Element => (
  <>
    <li>
      <Dot lines={{ added: 3, removed: 0 }} /> Changed code
    </li>
    <li>
      <Dot lines={{ added: 3, removed: 0 }} isWarned /> Changed code with a warning
    </li>
    <li>
      <Dot lines={{ added: 0, removed: 0 }} /> <Dot lines={{ added: 8, removed: 0 }} /> Bigger means
      more changed lines
    </li>
  </>
);
