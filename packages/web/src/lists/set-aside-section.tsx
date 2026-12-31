import { Fragment, type JSX } from 'react';
import { amountOfLines, storyNumbers } from '../text/amounts.js';
import { ListedCode } from '../code/listed-code.js';
import { CodeName, PlaceText } from '../text/code-text.js';
import type { CodeFile } from '../model/code-files.js';
import type { CodeRef } from '../model/code-refs.js';
import { lookupBy } from '../model/collections.js';
import { nameOf } from '../model/names.js';
import type { SetAsideEntry, SetAsideGroup, SetAsideKind } from '../model/set-aside.js';
import { OpenableEntry } from './openable-entry.js';
import type { SectionProps } from '../app/section.js';
import { SourceText } from '../text/source-text.js';
import { SET_ASIDE_WORDS } from '../text/words.js';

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

const NO_LINE = 'No line of this file changed';
const OF_THE_FILE = 'such as whether it can be run';

/** For an entry without a changed line. The file is absent when the package has nothing of it. */
function whyNoLine({ oldFilePath, tests }: SetAsideEntry, file: CodeFile | undefined): string {
  if (oldFilePath !== undefined) {
    return 'The path of this file changed, and none of its lines.';
  }

  if (file === undefined && tests !== undefined) {
    return `${NO_LINE}. A file that it references did, such as a template, or only something about the file itself, ${OF_THE_FILE}.`;
  }

  if (file === undefined) {
    return `${NO_LINE}: it is empty, or only something about the file itself changed, ${OF_THE_FILE}.`;
  }

  return file.rows.length === 0 && !file.mayGoOn
    ? 'This is an empty file.'
    : `${NO_LINE}, only something about the file itself, ${OF_THE_FILE}.`;
}

interface EntryProps extends Pick<SectionProps, 'review' | 'memory'> {
  kind: SetAsideKind;
  entry: SetAsideEntry;
}

const EntryCode = ({ kind, entry, review, memory }: EntryProps): JSX.Element => {
  const { filePath, lines } = entry;

  if (lines === undefined || lines.added + lines.removed > 0) {
    return <ListedCode review={review} memory={memory} owner={kind} filePath={filePath} />;
  }

  const [part] = review.details.ofEntry(kind, filePath);

  return (
    <p role="note" className="note">
      {whyNoLine(entry, part?.file)}
    </p>
  );
};

const Entry = (props: EntryProps): JSX.Element => {
  const { filePath, lines, oldFilePath, storyNumbers: stories, tests } = props.entry;

  return (
    <OpenableEntry
      name={
        <span className="place">
          <SourceText>{filePath}</SourceText>
        </span>
      }
      code={<EntryCode {...props} />}
    >
      {oldFilePath === undefined ? null : (
        <span className="place">
          {' '}
          was <SourceText>{oldFilePath}</SourceText>
        </span>
      )}{' '}
      <span className="note">
        {lines === undefined ? 'lines not counted' : amountOfLines(lines)}
      </span>{' '}
      {tests === undefined ? null : <TestedCode tests={tests} />}
      {stories.length === 0 ? null : <p>The rest of this file is in {storyNumbers(stories)}.</p>}
    </OpenableEntry>
  );
};

interface GroupProps extends Pick<SectionProps, 'review' | 'memory'> {
  group: SetAsideGroup;
}

const Group = ({ group: { entries, kind }, ...rest }: GroupProps): JSX.Element => {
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
            <Entry key={index} kind={kind} entry={entry} {...rest} />
          ))}
        </ul>
      </div>
    </details>
  );
};

export const SetAsideSection = ({ review, headingRef, memory }: SectionProps): JSX.Element => (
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
          <Group key={group.kind} group={group} review={review} memory={memory} />
        ))}
      </>
    )}
  </main>
);
