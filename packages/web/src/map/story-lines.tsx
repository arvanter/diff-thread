import type { JSX } from 'react';
import type { PlacedLink, PlacedStory } from './layout.js';

export const LineKind = {
  read: 'read',
  /** Between two cards, and not part of the reading order. */
  other: 'other',
} as const;

export type LineKind = (typeof LineKind)[keyof typeof LineKind];

interface LinesProps {
  kind: LineKind;
  links: readonly Pick<PlacedLink, 'line' | 'head' | 'isOldUse'>[];
}

export const Lines = ({ kind, links }: LinesProps): JSX.Element => (
  <>
    {[true, false].map((isOldUse) => {
      const alike = links.filter((link) => link.isOldUse === isOldUse);

      return alike.length === 0 ? null : (
        <g key={String(isOldUse)} className={`lines-${kind}`} data-old-use={isOldUse}>
          <path className="line" d={alike.map(({ line }) => line).join('')} />
          <path className="line-head" d={alike.map(({ head }) => head).join('')} />
        </g>
      );
    })}
  </>
);

interface StoryLinesProps {
  story: PlacedStory;
  areOthersShown: boolean;
}

export const StoryLines = ({
  story: { width, height, steps, others },
  areOthersShown,
}: StoryLinesProps): JSX.Element => (
  <svg aria-hidden="true" className="story-lines" width={width} height={height}>
    {areOthersShown ? <Lines kind={LineKind.other} links={others} /> : null}
    <Lines kind={LineKind.read} links={steps} />
  </svg>
);
