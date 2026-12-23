import type { JSX } from 'react';
import type { SectionWithMapProps } from '../section.js';
import { whyNoStories } from '../why-no-stories.js';
import { STATUS_ID } from './map-state.js';
import { StoryMap } from './story-map.js';

export const MapSection = ({ review, headingRef, map }: SectionWithMapProps): JSX.Element => {
  const hasMap = review.stories.length > 0;

  return (
    <main className="map-section">
      <h1 ref={headingRef} tabIndex={-1} aria-describedby={hasMap ? STATUS_ID : undefined}>
        Map of the change
      </h1>
      {hasMap ? (
        <StoryMap review={review} map={map} />
      ) : (
        <p>There are no stories in this change, so there is no map. {whyNoStories(review)}</p>
      )}
    </main>
  );
};
