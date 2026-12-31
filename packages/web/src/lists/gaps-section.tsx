import type { JSX, ReactNode } from 'react';
import { amountOfLines } from '../text/amounts.js';
import { ListedCode } from '../code/listed-code.js';
import { codeOpener, type CodeOpener } from '../code/panel-actions.js';
import { CodeLink } from '../ui/code-link.js';
import { CodeName, PlaceText } from '../text/code-text.js';
import { linesInWords } from '../text/code-words.js';
import type { Gap, GapGroup } from '../model/gaps.js';
import type { UnplacedChange } from '../model/unplaced-change.js';
import { OpenableEntry } from './openable-entry.js';
import type { SectionProps } from '../app/section.js';
import { SourceText } from '../text/source-text.js';
import { CHANGE_WORDS, EDGE_WORDS, GAP_WORDS, SYMBOL_WORDS } from '../text/words.js';

interface GapItemProps {
  gap: Gap;
  /** Absent in a change without a map. */
  onOpen: CodeOpener | undefined;
}

const GapItem = ({
  gap: { code, kind, places, spots, text },
  onOpen,
}: GapItemProps): JSX.Element => {
  const [spot] = spots;

  return (
    <li>
      <div className="code-name">
        <SourceText>{text}</SourceText>
      </div>{' '}
      {EDGE_WORDS[kind]} in{' '}
      <CodeLink code={code} onOpen={onOpen} {...(spot === undefined ? {} : { spot })} />
      {code.piece === undefined ? null : `, story ${String(code.piece.storyNumber)}`}.
      {places.map((place) => (
        <span key={place.filePath} className="place">
          {' '}
          <SourceText>{place.filePath}</SourceText>, {linesInWords(place)}
        </span>
      ))}
    </li>
  );
};

interface GapReasonProps extends Pick<GapItemProps, 'onOpen'> {
  group: GapGroup;
}

const GapReason = ({ group: { gaps, reason }, onOpen }: GapReasonProps): JSX.Element => {
  const { title, meaning } = GAP_WORDS[reason];

  return (
    <section>
      <h3>
        {title} <span className="count">{gaps.length}</span>
      </h3>
      <p className="note">{meaning}</p>
      <ul className="entries">
        {gaps.map((gap, index) => (
          <GapItem key={index} gap={gap} onOpen={onOpen} />
        ))}
      </ul>
    </section>
  );
};

interface UnplacedItemProps extends Pick<SectionProps, 'review' | 'memory'> {
  entry: UnplacedChange;
}

const UnplacedItem = ({ entry, review, memory }: UnplacedItemProps): JSX.Element => {
  const { change, place, lines } = entry;

  return (
    <OpenableEntry
      name={<CodeName symbol={change.symbol} />}
      code={<ListedCode review={review} memory={memory} owner={entry} filePath={place.filePath} />}
    >
      {' '}
      {SYMBOL_WORDS[change.kind]}, {CHANGE_WORDS[change.change]} <PlaceText place={place} />,{' '}
      {amountOfLines(lines)}
    </OpenableEntry>
  );
};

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

export const GapsSection = ({ review, headingRef, memory }: SectionProps): JSX.Element => {
  const { gaps, runWarnings, stories, unplaced } = review;
  const onOpen = stories.length === 0 ? undefined : codeOpener(review, memory);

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
            <UnplacedItem key={index} entry={entry} review={review} memory={memory} />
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
        note="A call or a reference is here when the code alone doesn’t say where it leads, so the stories have no link for it. Gaps in unchanged code are not listed. Neither are references to plain data, such as the fields of an interface or lookups in a list."
        isEmpty={gaps.length === 0}
        emptyText="None in the changed code."
      >
        {gaps.map((group) => (
          <GapReason key={group.reason} group={group} onOpen={onOpen} />
        ))}
      </Part>
    </main>
  );
};
