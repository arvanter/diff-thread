import type { SymbolId } from '@diffthread/core/types';
import { Fragment, type JSX, type ReactNode } from 'react';
import { nameWords, pathAndLine, splitAfterDots } from './code-words.js';
import type { CodeRef } from './model/code-refs.js';
import type { Place } from './model/places.js';
import { SourceText } from './source-text.js';

export const CodeName = ({ symbol }: { symbol: SymbolId }): JSX.Element => {
  const { part, name } = nameWords(symbol);

  return (
    <span className="code-name">
      {part === undefined ? null : `${part} `}
      {splitAfterDots(name).map((segment, index) => (
        <Fragment key={index}>
          {index === 0 ? null : <wbr />}
          <SourceText>{segment}</SourceText>
        </Fragment>
      ))}
    </span>
  );
};

export const PlaceText = ({ place }: { place: Place }): JSX.Element => (
  <span className="place">
    <SourceText>{pathAndLine(place)}</SourceText>
    {place.isOldCode ? ' in the old code' : null}
  </span>
);

interface CodeLineProps {
  code: CodeRef;
  /** The name as a link or a button. */
  name?: ReactNode;
}

export const CodeLine = ({
  code: { symbol, place, piece },
  name = <CodeName symbol={symbol} />,
}: CodeLineProps): JSX.Element => (
  <>
    {name} <PlaceText place={place} />
    {piece === undefined ? null : `, story ${String(piece.storyNumber)}`}
  </>
);
