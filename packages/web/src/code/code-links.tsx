import { EdgeKind } from '@diffthread/core/types';
import { Fragment, type JSX, type ReactNode } from 'react';
import { callersNotLoaded, listOf } from '../amounts.js';
import { CodeLine, CodeName } from '../code-text.js';
import { linesInWords, outsideInWords } from '../code-words.js';
import type { CardNotes } from '../model/card-notes.js';
import { isUnchanged, type CodeRef } from '../model/code-refs.js';
import { linesOfSpots } from '../model/code-spots.js';
import type { LinkedCode } from '../model/code-uses.js';
import type { Review } from '../model/review.js';
import { SourceText } from '../source-text.js';

const USED: Readonly<Record<EdgeKind, string>> = {
  [EdgeKind.call]: 'called',
  [EdgeKind.reference]: 'used',
  [EdgeKind.typeUsage]: 'used as a type',
};

const USES: Readonly<Record<EdgeKind, string>> = {
  [EdgeKind.call]: 'calls it',
  [EdgeKind.reference]: 'uses it',
  [EdgeKind.typeUsage]: 'uses it as a type',
};

const GROUPS: readonly { title: string; holds: (code: CodeRef) => boolean }[] = [
  { title: 'Changed code', holds: ({ piece }) => piece !== undefined },
  { title: 'Unchanged code', holds: isUnchanged },
  { title: 'Other code', holds: (code) => code.piece === undefined && !isUnchanged(code) },
];

function sentenceOf(verbs: readonly string[]): string {
  const words = listOf(verbs);

  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

interface LinkProps {
  linked: LinkedCode;
  /** How the one uses the other. */
  how: string;
  /** The file of the code that uses the other, which the page already names. */
  filePath: string;
  onOpen: (code: CodeRef) => void;
}

const Link = ({ linked: { code, spots }, how, filePath, onOpen }: LinkProps): JSX.Element => (
  <li>
    <CodeLine
      code={code}
      name={
        <button
          type="button"
          className="text-link"
          onClick={() => {
            onOpen(code);
          }}
        >
          <CodeName symbol={code.symbol} />
        </button>
      }
    />
    {code.piece === undefined && !isUnchanged(code) ? `, ${outsideInWords(code)}` : null}. {how}
    {linesOfSpots(spots).map((lines, index) => (
      <Fragment key={index}>
        ,{' '}
        {lines.filePath === filePath ? null : (
          <>
            <SourceText>{lines.filePath}</SourceText>,{' '}
          </>
        )}
        {linesInWords(lines)}
      </Fragment>
    ))}
    {spots.length === 0 ? ', at a place that isn’t known' : null}.
  </li>
);

interface LinkListProps extends Pick<LinkProps, 'onOpen'> {
  title: string;
  links: readonly LinkedCode[];
  howOf: (linked: LinkedCode) => LinkProps['how'];
  fileOf: (linked: LinkedCode) => LinkProps['filePath'];
  /** What the list misses. */
  children: ReactNode;
}

const LinkList = (props: LinkListProps): JSX.Element => {
  const { title, links, howOf, fileOf, onOpen, children } = props;

  return (
    <section className="code-links">
      <h3>{title}</h3>
      {links.length === 0 ? <p>None found.</p> : null}
      {GROUPS.map((group) => {
        const found = links.filter(({ code }) => group.holds(code));

        return found.length === 0 ? null : (
          <Fragment key={group.title}>
            <h4>{group.title}</h4>
            <ul className="code-list">
              {found.map((linked, index) => (
                <Link
                  key={index}
                  linked={linked}
                  how={howOf(linked)}
                  filePath={fileOf(linked)}
                  onOpen={onOpen}
                />
              ))}
            </ul>
          </Fragment>
        );
      })}
      {children}
    </section>
  );
};

function whatBothMiss({ piece }: CodeRef, { stop }: CardNotes): string {
  if (stop !== undefined && stop.hiddenCallers === undefined) {
    return 'Loading stopped at this code, so both lists miss some. ';
  }

  return piece === undefined
    ? 'The analysis looks only so far around the change, so for unchanged code both lists can miss some. '
    : '';
}

const HiddenCallers = ({ stop }: CardNotes): JSX.Element | null =>
  stop?.hiddenCallers === undefined ? null : (
    <p className="note">
      {callersNotLoaded(stop.hiddenCallers)}, so{' '}
      {stop.hiddenCallers === 1 ? 'it is not listed.' : 'they are not listed.'}
    </p>
  );

interface CodeLinksProps {
  review: Review;
  code: CodeRef;
  onOpen: (code: CodeRef) => void;
}

export const CodeLinks = ({ review: { details }, code, onOpen }: CodeLinksProps): JSX.Element => {
  const { uses, usedBy } = details.linksOf(code);
  const notes = details.notesOn(code);

  return (
    <>
      <LinkList
        title="Uses"
        links={uses}
        howOf={({ kinds }) => `${sentenceOf(kinds.map((kind) => USED[kind]))} here`}
        fileOf={() => code.place.filePath}
        onOpen={onOpen}
      >
        {notes.gaps.length === 0 ? null : (
          <p className="note">What a gap leads to isn’t known, so it isn’t listed.</p>
        )}
      </LinkList>
      <LinkList
        title="Used by"
        links={usedBy}
        howOf={({ kinds }) => sentenceOf(kinds.map((kind) => USES[kind]))}
        fileOf={(linked) => linked.code.place.filePath}
        onOpen={onOpen}
      >
        <HiddenCallers {...notes} />
      </LinkList>
      <p className="note">
        {whatBothMiss(code, notes)}Not listed: packages, tests, and uses that the change took out
        while the code at both ends stayed. The methods of a class have lists of their own. Both
        lists can miss more: code outside this project, and what the code alone doesn’t show, such
        as a use through an interface, of a value that is passed in, or of a field of plain data.
        {code.piece === undefined ? ' Gaps in unchanged code have no label.' : null}
      </p>
    </>
  );
};
