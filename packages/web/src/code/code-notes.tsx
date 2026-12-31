import { ChangeKind, FactKind, Side, type SymbolChange } from '@diffthread/core/types';
import { Fragment, type JSX } from 'react';
import { amount, amountOfPieces } from '../text/amounts.js';
import { Circle } from '../ui/circle.js';
import type { CardFact } from '../model/card-notes.js';
import type { CodePart } from '../model/code-parts.js';
import { codeKey, isRemoved, isUnchanged, type CodeRef } from '../model/code-refs.js';
import { compareSpots } from '../model/code-spots.js';
import { compareTexts } from '../model/collections.js';
import { WARNING_KINDS } from '../model/facts.js';
import type { Gap } from '../model/gaps.js';
import type { Review } from '../model/review.js';
import { SourceText } from '../text/source-text.js';
import { FACT_WORDS, SET_ASIDE_CODE_WORDS } from '../text/words.js';
import type { OpenedPart } from './shown-rows.js';

const MOVED = 'A piece that moved to another file, or got another name, counts as removed';

const CHANGE_NOTES: Partial<Readonly<Record<ChangeKind, string>>> = {
  [ChangeKind.added]: `Only the new code has this. ${MOVED} there and added here.`,
  [ChangeKind.removed]: `Only the old code has this. ${MOVED} here and added there.`,
};

const NO_LINE_OF_ITS_OWN =
  'None of the changed lines is its own: lines around it changed it, or a line that it shares with other code.';

function aboutChange({ change, hunks }: SymbolChange): string[] {
  const words = CHANGE_NOTES[change];

  return [
    ...(words === undefined ? [] : [words]),
    ...(hunks.length === 0 ? [NO_LINE_OF_ITS_OWN] : []),
  ];
}

function aboutOther(code: CodeRef): string {
  if (code.setAside !== undefined) {
    return `It is ${SET_ASIDE_CODE_WORDS[code.setAside]}, which is set aside as a whole. So the analysis doesn’t say whether this code changed.`;
  }

  if (code.place.isOldCode) {
    return 'Only the old code has this, but it isn’t listed as removed. That happens when the class around it gets another name, for example.';
  }

  return isUnchanged(code)
    ? 'It is here because it references changed code or is referenced by it, directly or through other code.'
    : 'No story shows this code, and the analysis doesn’t say whether it changed.';
}

const OLD_AND_NEW = 'Its old code and its new code are in different';

/** Its old code and its new code can be apart, and are the same places all the same. */
function aboutPlaces(parts: readonly CodePart[]): string[] {
  const placesOn = (side: Side): number[] =>
    parts.map(({ declared }) => declared?.count[side] ?? 0).filter((count) => count > 0);
  const places = Object.values(Side).map(placesOn);
  const files = Math.max(...places.map((counts) => counts.length));

  if (files > 1) {
    return [`Its code is in ${amount(files, 'file')}.`];
  }

  if (parts.length > 1) {
    return [`${OLD_AND_NEW} files.`];
  }

  const inFile = Math.max(...places.flat(), 0);

  if (inFile > 1) {
    return [`Its code is in ${amount(inFile, 'place')} in this file.`];
  }

  return parts[0]?.declared?.isApart === true ? [`${OLD_AND_NEW} places in this file.`] : [];
}

interface CodeNotesProps {
  review: Review;
  code: CodeRef;
  parts: readonly OpenedPart[];
  onOpenCircle: (circle: readonly CodeRef[]) => void;
}

function byPlace(left: Gap, right: Gap): number {
  const [from, to] = [left.spots[0], right.spots[0]];
  const order =
    from === undefined || to === undefined
      ? Number(from === undefined) - Number(to === undefined)
      : compareTexts(from.filePath, to.filePath) || compareSpots(from, to);

  return order || compareTexts(left.text, right.text);
}

function gapsWithoutLabel({ review, code, parts }: Omit<CodeNotesProps, 'onOpenCircle'>): Gap[] {
  const labeled = new Set(parts.flatMap(({ gaps }) => gaps.map(({ gap }) => gap)));

  return review.gaps
    .flatMap(({ gaps }) => gaps)
    .filter((gap) => codeKey(gap.code) === codeKey(code) && !labeled.has(gap))
    .sort(byPlace);
}

const OtherGaps = (props: CodeNotesProps): JSX.Element | null => {
  const gaps = gapsWithoutLabel(props);

  return gaps.length === 0 ? null : (
    <>
      {' '}
      Not in the lines below:{' '}
      {gaps.map(({ text }, index) => (
        <Fragment key={index}>
          {index === 0 ? null : ', '}
          <SourceText>{text}</SourceText>
        </Fragment>
      ))}
      .
    </>
  );
};

const Circles = ({ review, code, onOpenCircle }: CodeNotesProps): JSX.Element[] =>
  (review.details.notesOn(code).circles ?? []).map((circle, index) => (
    <Fragment key={index}>
      <Circle circle={circle} />
      <button
        type="button"
        className="text-link"
        onClick={() => {
          onOpenCircle(circle);
        }}
      >
        Follow this circle
      </button>
    </Fragment>
  ));

interface FactNoteProps extends CodeNotesProps {
  fact: CardFact;
}

const WIDELY_USED_BEFORE =
  'They are the ones in the old code: check that none of them still needs it.';

const FactNote = ({ fact: { kind, users }, ...props }: FactNoteProps): JSX.Element => {
  const { title, meaning } = FACT_WORDS[kind];
  const isGone = kind === FactKind.widelyUsed && isRemoved(props.code);

  return (
    <li className={WARNING_KINDS.includes(kind) ? 'warning' : undefined}>
      <b>{title}</b>
      {users === undefined ? null : `, by ${amountOfPieces(users)}`}.{' '}
      {isGone ? WIDELY_USED_BEFORE : meaning}
      {kind === FactKind.gap ? <OtherGaps {...props} /> : null}
      {kind === FactKind.circularDependency ? <Circles {...props} /> : null}
    </li>
  );
};

/** What to know about code before reading it: its facts first, and then what is special about it. */
export const CodeNotes = (props: CodeNotesProps): JSX.Element | null => {
  const { review, code, parts } = props;
  const { facts } = review.details.notesOn(code);
  const { piece } = code;
  const words = [
    ...(piece === undefined ? [aboutOther(code)] : aboutChange(piece.change)),
    ...aboutPlaces(parts),
  ];

  return facts.length + words.length === 0 ? null : (
    <ul aria-label="Good to know" className="code-notes">
      {facts.map((fact) => (
        <FactNote key={fact.kind} fact={fact} {...props} />
      ))}
      {words.map((text) => (
        <li key={text}>{text}</li>
      ))}
    </ul>
  );
};
