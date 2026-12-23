import { Fragment, type JSX } from 'react';
import { amountOfLines, storyNumbers } from './amounts.js';
import { CodeName, PlaceText } from './code-text.js';
import type { CodeRef } from './model/code-refs.js';
import { lookupBy } from './model/collections.js';
import { nameOf } from './model/names.js';
import type { SetAsideEntry, SetAsideGroup } from './model/set-aside.js';
import type { SectionProps } from './section.js';
import { SourceText } from './source-text.js';
import { SET_ASIDE_WORDS } from './words.js';

const TestedCode = ({ tests }: { tests: readonly CodeRef[] }): JSX.Element => {
  if (tests.length === 0) {
    return <p>Tests no changed code.</p>;
  }

  const withName = lookupBy(tests, ({ symbol }) => nameOf(symbol).text);

  return (
    <p>
      Tests{' '}
      {tests.map((code, index) => (
        <Fragment key={index}>
          {index === 0 ? null : ', '}
          <CodeName symbol={code.symbol} />
          {withName(nameOf(code.symbol).text).length === 1 ? null : (
            <>
              {' '}
              <PlaceText place={code.place} />
            </>
          )}
          {code.piece === undefined ? null : ` (story ${String(code.piece.storyNumber)})`}
        </Fragment>
      ))}
      .
    </p>
  );
};

const Entry = ({ entry }: { entry: SetAsideEntry }): JSX.Element => {
  const { filePath, lines, oldFilePath, storyNumbers: stories, tests } = entry;

  return (
    <li>
      <span className="place">
        <SourceText>{filePath}</SourceText>
        {oldFilePath === undefined ? null : (
          <>
            {' '}
            was <SourceText>{oldFilePath}</SourceText>
          </>
        )}
      </span>{' '}
      <span className="note">
        {lines === undefined ? 'lines not counted' : amountOfLines(lines)}
      </span>{' '}
      {tests === undefined ? null : <TestedCode tests={tests} />}
      {stories.length === 0 ? null : <p>The rest of this file is in {storyNumbers(stories)}.</p>}
    </li>
  );
};

const Group = ({ group: { entries, kind } }: { group: SetAsideGroup }): JSX.Element => {
  const { title, meaning } = SET_ASIDE_WORDS[kind];

  return (
    <details>
      <summary className="row">
        <span className="row-title">{title}</span> <b>{entries.length}</b>
      </summary>
      <div className="details-body">
        <p className="note">{meaning}</p>
        <ul className="entries">
          {entries.map((entry, index) => (
            <Entry key={index} entry={entry} />
          ))}
        </ul>
      </div>
    </details>
  );
};

export const SetAsideSection = ({ review, headingRef }: SectionProps): JSX.Element => (
  <main className="column">
    <h1 ref={headingRef} tabIndex={-1}>
      Set aside from the stories
    </h1>
    {review.setAside.length === 0 ? (
      <p className="intro">Nothing is set aside.</p>
    ) : (
      <>
        <p className="intro">
          These changes are in no story: whole files, or some lines of a file. Each group says why.
        </p>
        {review.setAside.map((group) => (
          <Group key={group.kind} group={group} />
        ))}
      </>
    )}
  </main>
);
