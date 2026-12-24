import type { JSX, ReactNode } from 'react';
import { amountOfLines } from './amounts.js';
import { CodeName, PlaceText } from './code-text.js';
import type { Gap, GapGroup, GapPlace } from './model/gaps.js';
import type { UnplacedChange } from './model/review.js';
import type { SectionProps } from './section.js';
import { SourceText } from './source-text.js';
import { CHANGE_WORDS, EDGE_WORDS, GAP_WORDS, SYMBOL_WORDS } from './words.js';

function whereIn({ lines, isOldCode, isPartlyUnknown }: GapPlace): string {
  const known =
    lines.length === 0 ? [] : [`${lines.length === 1 ? 'line' : 'lines'} ${lines.join(', ')}`];
  const unknown = isPartlyUnknown ? ['somewhere in the template'] : [];

  return `${[...known, ...unknown].join(' and ')}${isOldCode ? ' in the old code' : ''}`;
}

const GapItem = ({ gap: { code, kind, places, text } }: { gap: Gap }): JSX.Element => (
  <li>
    <div className="code-name">
      <SourceText>{text}</SourceText>
    </div>{' '}
    {EDGE_WORDS[kind]} in <CodeName symbol={code.symbol} />
    {code.piece === undefined ? null : `, story ${String(code.piece.storyNumber)}`}.
    {places.map((place) => (
      <span key={place.filePath} className="place">
        {' '}
        <SourceText>{place.filePath}</SourceText>, {whereIn(place)}
      </span>
    ))}
  </li>
);

const GapReason = ({ group: { gaps, reason } }: { group: GapGroup }): JSX.Element => {
  const { title, meaning } = GAP_WORDS[reason];

  return (
    <section>
      <h3>
        {title} <span className="count">{gaps.length}</span>
      </h3>
      <p className="note">{meaning}</p>
      <ul className="entries">
        {gaps.map((gap, index) => (
          <GapItem key={index} gap={gap} />
        ))}
      </ul>
    </section>
  );
};

const UnplacedItem = ({ change, place, lines }: UnplacedChange): JSX.Element => (
  <li>
    <CodeName symbol={change.symbol} /> {SYMBOL_WORDS[change.kind]}, {CHANGE_WORDS[change.change]}{' '}
    <PlaceText place={place} />, {amountOfLines(lines)}
  </li>
);

interface PartProps {
  title: string;
  note?: string;
  isEmpty: boolean;
  emptyText: string;
  children: ReactNode;
}

const Part = ({ title, note, isEmpty, emptyText, children }: PartProps): JSX.Element => (
  <section>
    <h2>{title}</h2>
    {note === undefined ? null : <p className="note">{note}</p>}
    {isEmpty ? <p>{emptyText}</p> : children}
  </section>
);

export const GapsSection = ({ review, headingRef }: SectionProps): JSX.Element => {
  const { gaps, runWarnings, unplaced } = review;

  return (
    <main className="column">
      <h1 ref={headingRef} tabIndex={-1}>
        What DiffThread couldn’t work out
      </h1>
      <p className="intro">Check these by hand.</p>
      <Part
        title="Changes that fit nowhere"
        isEmpty={unplaced.length === 0}
        emptyText="None. Every changed line is in a story or set aside."
      >
        <p>This is a bug in DiffThread, not in the change. Check these by hand.</p>
        <ul className="entries">
          {unplaced.map((entry, index) => (
            <UnplacedItem key={index} {...entry} />
          ))}
        </ul>
      </Part>
      <Part title="Limits on this run" isEmpty={runWarnings.length === 0} emptyText="None.">
        <ul className="entries">
          {runWarnings.map((warning, index) => (
            <li key={index}>
              <SourceText>{warning}</SourceText>
            </li>
          ))}
        </ul>
      </Part>
      <Part
        title="Links it couldn’t follow"
        note="A call or a use is here when the code alone doesn’t say where it leads, so the stories have no link for it. Gaps in unchanged code are not listed. Neither are uses of plain data, such as the fields of an interface or lookups in a list."
        isEmpty={gaps.length === 0}
        emptyText="None in the changed code."
      >
        {gaps.map((group) => (
          <GapReason key={group.reason} group={group} />
        ))}
      </Part>
    </main>
  );
};
