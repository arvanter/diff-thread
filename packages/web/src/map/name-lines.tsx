import type { JSX } from 'react';
import { SourceText } from '../source-text.js';

interface NameLinesProps {
  part: string | undefined;
  lines: readonly string[];
  whole: string;
  lineHeight: number;
}

/** The lines a name was broken into, each as high as the layout counted. */
export const NameLines = ({ part, lines, whole, lineHeight }: NameLinesProps): JSX.Element => (
  <span className="name-lines" {...(lines.join('') === whole ? {} : { title: whole })}>
    {part === undefined ? null : (
      <span className="name-part" style={{ height: lineHeight }}>
        {part}
      </span>
    )}
    {lines.map((line, index) => (
      <span key={index} className="name-line" style={{ height: lineHeight }}>
        <SourceText>{line}</SourceText>
      </span>
    ))}
  </span>
);
