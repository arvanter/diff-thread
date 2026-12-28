import type { JSX } from 'react';
import { useLightOnLines } from '../pick/light-of-pick.js';
import { LightOnLines, type MovingLight } from '../pick/moving-light.js';
import type { PlacedGroup } from './group-layout.js';
import { LayersOfLines } from './lines-of-groups.js';
import type { LooksOfGroup } from './pick-on-groups.js';

interface LinesInBoxProps {
  /** An opened one. */
  box: PlacedGroup;
  looks: LooksOfGroup | undefined;
  moving: MovingLight | undefined;
}

/** Between the files of a box, counted from its corner. */
export const LinesInBox = ({
  box: { group, lines = [], width, height },
  looks,
  moving,
}: LinesInBoxProps): JSX.Element => {
  const light = useLightOnLines(moving, group);

  return (
    <svg className="story-lines" width={width} height={height}>
      <LayersOfLines lines={lines} lookOf={looks?.lookOfLine} />
      {light && light.light.lines.length > 0 ? <LightOnLines {...light} /> : null}
    </svg>
  );
};
