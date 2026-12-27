import { memo, useLayoutEffect, useMemo, useState, type JSX, type ReactNode } from 'react';
import type { GroupLineOpener } from '../../code/panel-actions.js';
import type { GroupLink } from '../../model/group-links.js';
import { hasFrameOfPick } from '../../ui/frame.js';
import type { Box } from '../layout.js';
import { elementIdOf } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import { Glow } from '../pick/glow.js';
import { LightOnGlow, LightOnLines, type MovingLight } from '../pick/moving-light.js';
import { FrameAtLineEnd, PointedLine } from '../pick/pointed-line.js';
import { PressableLine } from '../story-lines.js';
import { BoxLine, LineLayer, LineStrength } from './box-line.js';
import type { GroupLayout, GroupLine, PlacedGroup } from './group-layout.js';
import { shapeOf } from './line-shape.js';
import { plainLine, type LineOnMap, type PickOnGroups } from './pick-on-groups.js';

const FROM_THE_BOTTOM = [LineStrength.faint, LineStrength.further, LineStrength.full];

const keyOf = ({ link: { first, second } }: GroupLine): string =>
  [first, second].map((group) => elementIdOf({ group })).join(' ');

const BESIDE_BOXES = 'beside-boxes';

function rectangle({ x, y, width, height }: Box): string {
  return `M${String(x)} ${String(y)}h${String(width)}v${String(height)}h${String(-width)}z`;
}

interface LinesToPressProps {
  layout: GroupLayout;
  onOpenLine: GroupLineOpener;
  /** With the line that has the mouse, and with none once it has left. */
  onPoint: (line: GroupLine | undefined) => void;
}

const LinesToPress = memo(
  ({
    layout: { groups, lines, width, height },
    onOpenLine,
    onPoint,
  }: LinesToPressProps): JSX.Element => (
    <>
      <clipPath id={BESIDE_BOXES}>
        <path
          clipRule="evenodd"
          d={[{ x: 0, y: 0, width, height }, ...groups].map(rectangle).join('')}
        />
      </clipPath>
      <g className="lines-to-press" clipPath={`url(#${BESIDE_BOXES})`}>
        {lines.map((line) => (
          <PressableLine
            key={keyOf(line)}
            line={shapeOf({ ...plainLine(line), points: line.points }).line}
            onPress={() => {
              onOpenLine(line.link);
            }}
            onPoint={(isThere) => {
              onPoint(isThere ? line : undefined);
            }}
          />
        ))}
      </g>
    </>
  ),
);

interface ShownLines {
  layout: GroupLayout;
  pick: PickOnGroups | undefined;
}

type Drawn = Omit<LineOnMap, 'strength'> &
  Pick<GroupLine, 'points'> &
  Pick<GroupLink, 'isOldUse' | 'isThrough'>;

function drawnLine(
  line: GroupLine,
  pick: PickOnGroups | undefined,
): { drawn: Drawn; strength: LineStrength } {
  const { points, link } = line;
  const { isOldUse, isThrough } = link;
  const { strength, ...look } = (pick?.lookOfLine ?? plainLine)(line);

  return { drawn: { ...look, points, isOldUse, isThrough }, strength };
}

const LayersOfLines = memo(({ layout: { lines }, pick }: ShownLines): JSX.Element => {
  const shown = lines.map((line) => ({ key: keyOf(line), ...drawnLine(line, pick) }));

  return (
    <>
      {FROM_THE_BOTTOM.map((layer) => (
        <LineLayer key={layer} strength={layer}>
          {shown
            .filter(({ strength }) => strength === layer)
            .map(({ key, drawn }) => (
              <BoxLine key={key} {...drawn} />
            ))}
        </LineLayer>
      ))}
    </>
  );
});

interface Marked {
  /** Under the mouse. */
  pointed: GroupLine | undefined;
  focused: GroupLink | undefined;
}

/** The one with the focus lies above the one under the mouse. */
function linesThatStandOut({ lines }: GroupLayout, { pointed, focused }: Marked): GroupLine[] {
  return [
    ...(pointed === undefined || pointed.link === focused ? [] : [pointed]),
    ...lines.filter(({ link }) => link === focused),
  ];
}

function endsToFrame(
  lines: readonly GroupLine[],
  { layout: { groups }, pick }: ShownLines,
): PlacedGroup[] {
  return groups.filter(
    ({ group }) =>
      lines.some(({ link }) => link.first === group || link.second === group) &&
      !(pick !== undefined && hasFrameOfPick(pick.looksOf(group).look)),
  );
}

interface LinesOfGroupsProps extends ShownLines, Pick<LinesToPressProps, 'onOpenLine'> {
  moving: MovingLight | undefined;
  /** What is above the lines, and says which line has the focus. */
  children: (onFocusLine: (line: GroupLink | undefined) => void) => ReactNode;
}

export const LinesOfGroups = ({
  layout,
  pick,
  moving,
  onOpenLine,
  children,
}: LinesOfGroupsProps): JSX.Element => {
  const [pointed, setPointed] = useState<GroupLine>();
  const [focused, setFocused] = useState<GroupLink>();
  const { groups, width, height } = layout;
  const above = useMemo(() => children(setFocused), [children]);
  const standing = linesThatStandOut(layout, { pointed, focused });
  const { spot } = pick ?? {};
  const pickedBox = spot?.file === undefined && groups.find(({ group }) => group === spot?.group);
  const frame = useMemo(
    () => (pickedBox ? { place: pickedBox, kind: FrameKind.box } : undefined),
    [pickedBox],
  );

  useLayoutEffect(() => {
    setPointed(undefined);
  }, [layout]);

  return (
    <>
      {frame ? <Glow frame={frame} /> : null}
      {frame && moving ? <LightOnGlow {...moving} frame={frame} /> : null}
      <svg aria-hidden="true" className="story-lines" width={width} height={height}>
        <LayersOfLines layout={layout} pick={pick} />
        {standing.map((line) => (
          <PointedLine
            key={keyOf(line)}
            {...drawnLine(line, pick).drawn}
            hasFocus={line.link === focused}
          />
        ))}
        {moving ? <LightOnLines {...moving} /> : null}
        <LinesToPress layout={layout} onOpenLine={onOpenLine} onPoint={setPointed} />
      </svg>
      {above}
      {endsToFrame(standing, { layout, pick }).map((box) => (
        <FrameAtLineEnd key={elementIdOf(box)} {...box} />
      ))}
    </>
  );
};
