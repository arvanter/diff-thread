import { memo, useMemo, type JSX } from 'react';
import type { GroupLineOpener } from '../../code/panel-actions.js';
import { elementIdOf } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import { Glow } from '../pick/glow.js';
import { LightOnGlow, LightOnLines, type MovingLight } from '../pick/moving-light.js';
import { PressableLine } from '../story-lines.js';
import { BoxLine, LineLayer, LineStrength } from './box-line.js';
import type { GroupLayout, GroupLine } from './group-layout.js';
import { shapeOf } from './line-shape.js';
import { plainLine, type PickOnGroups } from './pick-on-groups.js';

const FROM_THE_BOTTOM = [LineStrength.faint, LineStrength.further, LineStrength.full];

const keyOf = ({ link: { first, second } }: GroupLine): string =>
  [first, second].map((group) => elementIdOf({ group })).join(' ');

interface LinesToPressProps {
  lines: readonly GroupLine[];
  onOpenLine: GroupLineOpener;
}

/** Of their own, since a line is drawn anew in another layer when something else is picked. */
const LinesToPress = memo(({ lines, onOpenLine }: LinesToPressProps): JSX.Element => (
  <g>
    {lines.map((line) => (
      <PressableLine
        key={keyOf(line)}
        line={shapeOf({ ...plainLine(line), points: line.points }).line}
        onPress={() => {
          onOpenLine(line.link);
        }}
      />
    ))}
  </g>
));

interface LinesOfGroupsProps extends Pick<LinesToPressProps, 'onOpenLine'> {
  layout: GroupLayout;
  pick: PickOnGroups | undefined;
  moving: MovingLight | undefined;
}

export const LinesOfGroups = ({
  layout: { groups, lines, width, height },
  pick,
  moving,
  onOpenLine,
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
        <LinesToPress lines={lines} onOpenLine={onOpenLine} />
      </svg>
    </>
  );
};
