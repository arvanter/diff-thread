import type { JSX } from 'react';
import { SourceText } from '../text/source-text.js';
import type { CutText } from './fit-text.js';

export const Cut = ({ text: { shown, whole } }: { text: CutText }): JSX.Element => (
  <span {...(shown === whole ? {} : { title: whole })}>
    <SourceText>{shown}</SourceText>
  </span>
);
