import type { JSX } from 'react';
import { LinesText, TextWithNames } from '../text/code-text.js';
import { UNKNOWN_PLACE, linkInWords } from '../text/code-words.js';
import { linesOfSpots } from '../model/code-spots.js';
import type { Connection } from '../model/connections.js';
import { OpenCodeTool, StepTools } from './bar-tools.js';
import type { PanelActions } from './panel-actions.js';
import type { PanelStep } from './panel-state.js';
import type { OpenedPart } from './shown-rows.js';

interface LinkBarProps {
  link: Connection;
  /** The place the reviewer is at; absent when none is known. */
  spot: PanelStep['spot'];
  parts: readonly OpenedPart[];
  actions: Pick<PanelActions, 'follow' | 'goToPlace'>;
}

const PlaceOfUse = ({ link, spot, parts }: Omit<LinkBarProps, 'actions'>): JSX.Element => {
  const { places, from } = link;
  const [lines] = linesOfSpots(spot === undefined ? [] : [spot]);

  if (lines === undefined) {
    return <>{UNKNOWN_PLACE}</>;
  }

  const number = places.findIndex((place) => place.spot === spot) + 1;
  const marks = parts.flatMap((part) => part.link?.marks ?? []);
  const isHere = marks.some(({ place }) => place.spot === spot);

  return (
    <>
      {places.length === 1 ? null : `place ${String(number)} of ${String(places.length)}, `}
      <LinesText lines={lines} filePath={from.place.filePath} />
      {isHere ? null : ', which isn’t among the lines below'}
    </>
  );
};

/** The use of other code that is open: where it is, and how to go on from there. */
export const LinkBar = ({ actions, ...props }: LinkBarProps): JSX.Element => {
  const { link } = props;

  return (
    <div role="group" aria-label="The link" className="link-bar">
      <p>
        <b>
          <TextWithNames words={linkInWords(link)} />
        </b>
        :{' '}
        <span aria-live="polite" aria-atomic>
          <PlaceOfUse {...props} />
        </span>
        .
      </p>
      {link.places.length < 2 ? null : <StepTools name="place" onTurn={actions.goToPlace} />}
      <OpenCodeTool code={link.to} onOpen={actions.follow} />
    </div>
  );
};
