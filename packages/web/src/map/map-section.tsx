import type { JSX } from 'react';
import { piecesReviewed } from '../text/amounts.js';
import { PanelLayout, leaveFull } from '../code/panel-state.js';
import { countInChange } from '../model/reviewed.js';
import type { SectionProps } from '../app/section.js';
import { whyNoStories } from '../text/why-no-stories.js';
import { MapKind, STATUS_ID, shownMap } from './map-state.js';
import { StoryMap } from './story-map.js';

export const MapSection = ({ review, headingRef, memory }: SectionProps): JSX.Element => {
  const hasMap = review.stories.length > 0;
  const isFull = memory.panel.layout === PanelLayout.full;
  const isHidden = isFull || (hasMap && shownMap(memory.state) === MapKind.group);

  return (
    <main className="map-section">
      <div className={isHidden ? 'visually-hidden' : 'map-title'}>
        <h1
          ref={headingRef}
          tabIndex={-1}
          aria-describedby={hasMap && !isFull ? STATUS_ID : undefined}
          onKeyDown={({ key, repeat }) => {
            if (key === 'Escape' && !repeat) {
              memory.changePanel(leaveFull);
            }
          }}
        >
          Map of the change
        </h1>
        {isHidden || memory.reviewed.size === 0 ? null : (
          <>
            {' '}
            <p className="note">{piecesReviewed(countInChange(review, memory.reviewed))}</p>
          </>
        )}
      </div>
      {hasMap ? (
        <StoryMap review={review} memory={memory} />
      ) : (
        <p>There are no stories in this change, so there is no map. {whyNoStories(review)}</p>
      )}
    </main>
  );
};
