import { FactKind } from '@diffthread/core/types';
import { useMemo, useRef, type JSX } from 'react';
import { amount } from '../text/amounts.js';
import { LinesText, TextWithNames } from '../text/code-text.js';
import { UNKNOWN_PLACE, linesIn, linkInWords, plainWords } from '../text/code-words.js';
import { circleSteps, type CircleStep } from '../model/circle-steps.js';
import type { CodeRef } from '../model/code-refs.js';
import type { CodeRow } from '../model/code-rows.js';
import { linesOfSpots, type CodeSpot } from '../model/code-spots.js';
import type { Review } from '../model/review.js';
import { FACT_WORDS } from '../text/words.js';
import { CodeTable } from './code-table.js';
import { useFocusOnRow } from './focus-on-row.js';
import { PlaceState } from './line-text.js';
import type { PanelActions } from './panel-actions.js';
import type { PanelStep } from './panel-state.js';
import { openedParts, withLink, type OpenedPart } from './shown-rows.js';
import { Columns, TableRowKind } from './table-rows.js';

interface LineAt {
  part: OpenedPart;
  row: number;
  spot: CodeSpot;
}

function lineOf({ from, link, place }: CircleStep, details: Review['details']): LineAt | undefined {
  if (link === undefined || place === undefined) {
    return undefined;
  }

  const parts = withLink(openedParts(details.ofCode(from), details, from.piece), link);

  return parts
    .flatMap((part) => (part.link?.marks ?? []).map((mark) => ({ part, ...mark })))
    .filter((mark) => mark.place === place && place.spot.isExact)
    .map(({ part, row }) => ({ part, row, spot: place.spot }))[0];
}

interface LineProps {
  line: LineAt;
  name: string;
  wholeLines: ReadonlySet<CodeRow>;
  onShowWholeLine: (line: CodeRow) => void;
}

const LineOfStep = ({ line, name, wholeLines, onShowWholeLine }: LineProps): JSX.Element => {
  const { part, row, spot } = line;
  const { rows } = part.file;
  const box = useRef<HTMLDivElement>(null);
  const focusOnRow = useFocusOnRow(box);

  return (
    <div ref={box}>
      <CodeTable
        name={name}
        rows={[{ key: 'line', row: { kind: TableRowKind.line, now: row } }]}
        look={{
          part,
          columns: Columns.one,
          sides: [spot.side],
          digits: String(spot.end.line).length,
          spotsAt: () => [{ ...spot, place: PlaceState.open }],
          wholeLines,
          onShow: () => undefined,
          onShowWholeLine: (index) => {
            const shown = rows[index];

            if (shown !== undefined) {
              focusOnRow(index);
              onShowWholeLine(shown);
            }
          },
          onOpen: undefined,
        }}
      />
    </div>
  );
};

interface StepProps extends Pick<
  OpenedCircleProps,
  'wholeLines' | 'onShowWholeLine' | 'onOpenLink'
> {
  step: CircleStep;
  line: LineAt | undefined;
}

const Step = ({ step, line, onOpenLink, ...look }: StepProps): JSX.Element => {
  const { from, to, place, others } = step;
  const words = linkInWords({ from, to, isOldUse: false });
  const [lines] = linesOfSpots(place === undefined ? [] : [place.spot]);

  return (
    <li>
      <p>
        <b>
          <TextWithNames words={words} />
        </b>
        :{' '}
        {place === undefined || lines === undefined ? (
          UNKNOWN_PLACE
        ) : (
          <button
            type="button"
            className="text-link"
            aria-label={`${linesIn('', lines)}: ${plainWords(words)}`}
            onClick={() => {
              onOpenLink(from, to, place.spot);
            }}
          >
            <LinesText lines={lines} filePath="" />
          </button>
        )}
        {others === 0 ? null : `, and ${amount(others, 'more place')}`}.
        {place?.spot.isExact === true && line === undefined
          ? ' The text of this line isn’t here.'
          : null}
      </p>
      {line === undefined ? null : (
        <LineOfStep line={line} name={`Where ${plainWords(words)}`} {...look} />
      )}
    </li>
  );
};

interface OpenedCircleProps {
  review: Review;
  circle: readonly CodeRef[];
  wholeLines: PanelStep['wholeLines'];
  onShowWholeLine: (line: CodeRow) => void;
  onOpenLink: PanelActions['followLink'];
}

/** A circular dependency, one step after the other, with the line that makes each. */
export const OpenedCircle = ({
  review: { details },
  circle,
  ...rest
}: OpenedCircleProps): JSX.Element => {
  const steps = useMemo(
    () =>
      circleSteps(circle, details.connection).map((step) => ({
        step,
        line: lineOf(step, details),
      })),
    [circle, details],
  );

  return (
    <>
      <p className="note">
        {FACT_WORDS[FactKind.circularDependency].meaning} Each line below is the first one in the
        new code that calls or references the next piece.
      </p>
      <ol aria-label="The steps of the circle" className="circle-steps">
        {steps.map((step, index) => (
          <Step key={index} {...step} {...rest} />
        ))}
      </ol>
    </>
  );
};
