import { EdgeKind } from '@diffthread/core/types';
import { Fragment, type JSX, type ReactNode } from 'react';
import { callersNotLoaded, capitalized, listOf } from '../text/amounts.js';
import { CodeLine, CodeName, LinesText } from '../text/code-text.js';
import {
  UNKNOWN_PLACE,
  linesIn,
  linkInWords,
  outsideInWords,
  plainWords,
  usedHere,
} from '../text/code-words.js';
import type { CardNotes } from '../model/card-notes.js';
import { isUnchanged, type CodeRef } from '../model/code-refs.js';
import { linesOfSpots } from '../model/code-spots.js';
import type { LinkedCode } from '../model/code-uses.js';
import type { Connection } from '../model/connections.js';
import type { Review } from '../model/review.js';

const USES: Readonly<Record<EdgeKind, string>> = {
  [EdgeKind.call]: 'calls it',
  [EdgeKind.reference]: 'references it',
  [EdgeKind.typeUsage]: 'references it as a type',
};

const GROUPS: readonly { title: string; holds: (code: CodeRef) => boolean }[] = [
  { title: 'Changed code', holds: ({ piece }) => piece !== undefined },
  { title: 'Unchanged code', holds: isUnchanged },
  { title: 'Other code', holds: (code) => code.piece === undefined && !isUnchanged(code) },
];

type Use = Pick<Connection, 'from' | 'to' | 'isOldUse'>;

interface LinesOfUseProps {
  use: Use;
  spots: LinkedCode['spots'];
  onOpen: (from: CodeRef, to: CodeRef) => void;
}

/** Where the one uses the other, which opens there. */
const LinesOfUse = ({ use, spots, onOpen }: LinesOfUseProps): JSX.Element => {
  const { from, to } = use;
  const { filePath } = from.place;
  const found = linesOfSpots(spots);
  const words =
    found.length === 0 ? UNKNOWN_PLACE : found.map((lines) => linesIn(filePath, lines)).join(', ');

  return (
    <button
      type="button"
      className="text-link"
      aria-label={`${words}: ${plainWords(linkInWords(use))}`}
      onClick={() => {
        onOpen(from, to);
      }}
    >
      {found.length === 0 ? UNKNOWN_PLACE : null}
      {found.map((lines, index) => (
        <Fragment key={index}>
          {index === 0 ? null : ', '}
          <LinesText lines={lines} filePath={filePath} />
        </Fragment>
      ))}
    </button>
  );
};

interface LinkProps {
  linked: LinkedCode;
  use: Use;
  /** How the one uses the other. */
  how: string;
  onOpen: (code: CodeRef) => void;
  onOpenLink: LinesOfUseProps['onOpen'];
}

const Link = ({ linked, use, how, onOpen, onOpenLink }: LinkProps): JSX.Element => {
  const { code, spots } = linked;

  return (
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
      {code.piece === undefined && !isUnchanged(code) ? `, ${outsideInWords(code)}` : null}. {how},{' '}
      <LinesOfUse use={use} spots={spots} onOpen={onOpenLink} />.
    </li>
  );
};

interface LinkListProps extends Pick<LinkProps, 'onOpen' | 'onOpenLink'> {
  title: string;
  links: readonly LinkedCode[];
  howOf: (linked: LinkedCode) => LinkProps['how'];
  useOf: (linked: LinkedCode) => Use;
  /** What the list misses. */
  children: ReactNode;
}

const LinkList = (props: LinkListProps): JSX.Element => {
  const { title, links, howOf, useOf, onOpen, onOpenLink, children } = props;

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
                  use={useOf(linked)}
                  how={howOf(linked)}
                  onOpen={onOpen}
                  onOpenLink={onOpenLink}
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

interface CodeLinksProps extends Pick<LinkProps, 'onOpen' | 'onOpenLink'> {
  review: Review;
  code: CodeRef;
}

export const CodeLinks = ({
  review: { details },
  code,
  ...actions
}: CodeLinksProps): JSX.Element => {
  const { uses, usedBy } = details.linksOf(code);
  const notes = details.notesOn(code);

  return (
    <>
      <LinkList
        title="References"
        links={uses}
        howOf={({ kinds }) => usedHere(kinds)}
        useOf={({ code: to, isOldUse }) => ({ from: code, to, isOldUse })}
        {...actions}
      >
        {notes.gaps.length === 0 ? null : (
          <p className="note">What a gap leads to isn’t known, so it isn’t listed.</p>
        )}
      </LinkList>
      <LinkList
        title="Referenced by"
        links={usedBy}
        howOf={({ kinds }) => capitalized(listOf(kinds.map((kind) => USES[kind])))}
        useOf={({ code: from, isOldUse }) => ({ from, to: code, isOldUse })}
        {...actions}
      >
        <HiddenCallers {...notes} />
      </LinkList>
      <p className="note">
        {whatBothMiss(code, notes)}Not listed: packages, tests, and references that the change took
        out while the code at both ends stayed. The methods of a class have lists of their own. Both
        lists can miss more: code outside this project, and what the code alone doesn’t show, such
        as a reference through an interface, to a value that is passed in, or to a field of plain
        data.
        {code.piece === undefined ? ' Gaps in unchanged code have no label.' : null}
      </p>
    </>
  );
};
