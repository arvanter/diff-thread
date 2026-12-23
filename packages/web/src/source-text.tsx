import type { JSX } from 'react';
import { visible } from './visible.js';

/** Text from the reviewed change: a name, a path, a ref, a message or the text of a gap. */
export const SourceText = ({ children }: { children: string }): JSX.Element => (
  <bdi className="source" dir="ltr">
    {visible(children)}
  </bdi>
);
