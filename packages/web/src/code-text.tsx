import type { SymbolId } from '@diffthread/core/types';
import { Fragment, type JSX } from 'react';
import type { CodeRef } from './model/code-refs.js';
import { nameOf } from './model/names.js';
import type { Place } from './model/places.js';
import { SourceText } from './source-text.js';

const AFTER_DOT = /(?<=\.)/u;

export const CodeName = ({ symbol }: { symbol: SymbolId }): JSX.Element => {
  const { part, text } = nameOf(symbol);

  return (
    <span className="code-name">
      {part === undefined ? null : `${part} of `}
      {text.split(AFTER_DOT).map((segment, index) => (
        <Fragment key={index}>
          {index === 0 ? null : <wbr />}
          <SourceText>{segment}</SourceText>
        </Fragment>
      ))}
    </span>
  );
};

export const PlaceText = ({ place }: { place: Place }): JSX.Element => {
  const { filePath, line, isOldCode } = place;

  return (
    <span className="place">
      <SourceText>{line === undefined ? filePath : `${filePath}:${String(line)}`}</SourceText>
      {isOldCode ? ' in the old code' : null}
    </span>
  );
};

export const CodeLine = ({ code: { symbol, place, piece } }: { code: CodeRef }): JSX.Element => (
  <>
    <CodeName symbol={symbol} /> <PlaceText place={place} />
    {piece === undefined ? null : `, story ${String(piece.storyNumber)}`}
  </>
);
