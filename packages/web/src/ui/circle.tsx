import type { JSX, ReactNode } from 'react';
import { CodeLine, CodeName } from '../text/code-text.js';
import { outsideInWords } from '../text/code-words.js';
import type { CodeRef } from '../model/code-refs.js';

interface CircleProps {
  circle: readonly CodeRef[];
  /** Its name as a link or a button. */
  nameOf?: (code: CodeRef) => ReactNode;
}

/** The code of a circular dependency, one use after the other, back to where it starts. */
export const Circle = ({ circle, nameOf }: CircleProps): JSX.Element => (
  <ol className="circle">
    {circle.map((code, index) => (
      <li key={index}>
        {index === 0 ? null : 'references '}
        {index === circle.length - 1 ? (
          <>
            <CodeName symbol={code.symbol} /> again
          </>
        ) : (
          <CodeLine code={code} name={nameOf?.(code)} />
        )}
        {code.piece === undefined ? `, ${outsideInWords(code)}` : null}
      </li>
    ))}
  </ol>
);
