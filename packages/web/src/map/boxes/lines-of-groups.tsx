import { useMemo, type JSX } from 'react';
import { elementIdOf } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import { Glow } from '../pick/glow.js';
import { LightOnGlow, LightOnLines, type MovingLight } from '../pick/moving-light.js';
import { BoxLine, LineLayer, LineStrength } from './box-line.js';
import type { GroupLayout, GroupLine } from './group-layout.js';
import { plainLine, type PickOnGroups } from './pick-on-groups.js';

const FROM_THE_BOTTOM = [LineStrength.faint, LineStrength.further, LineStrength.full];

const keyOf = ({ link: { first, second } }: GroupLine): string =>
  [first, second].map((group) => elementIdOf({ group })).join(' ');

interface LinesOfGroupsProps {
  layout: GroupLayout;
  pick: PickOnGroups | undefined;
  moving: MovingLight | undefined;
}

export const LinesOfGroups = ({
  layout: { groups, lines, width, height },
  pick,
  moving,
}: LinesOfGroupsProps): JSX.Element => {
  const { spot } = pick ?? {};
  const pickedBox = spot?.file === undefined && groups.find(({ group }) => group === spot?.group);
  const frame = useMemo(
    () => (pickedBox ? { place: pickedBox, kind: FrameKind.box } : undefined),
    [pickedBox],
  );
  const shown = lines.map((line) => ({ line, ...(pick?.lookOfLine ?? plainLine)(line) }));

  return (
    <>
      {frame ? <Glow frame={frame} /> : null}
      {frame && moving ? <LightOnGlow {...moving} frame={frame} /> : null}
      <svg aria-hidden="true" className="story-lines" width={width} height={height}>
        {FROM_THE_BOTTOM.map((layer) => (
          <LineLayer key={layer} strength={layer}>
            {shown
              .filter(({ strength }) => strength === layer)
              .map(({ line, strength: _strength, ...drawn }) => (
                <BoxLine
                  key={keyOf(line)}
                  points={line.points}
                  isOldUse={line.link.isOldUse}
                  isThrough={line.link.isThrough}
                  {...drawn}
                />
              ))}
          </LineLayer>
        ))}
        {moving ? <LightOnLines {...moving} /> : null}
      </svg>
    </>
  );
};
