import {
  memo,
  useLayoutEffect,
  useMemo,
  useState,
  type ComponentProps,
  type JSX,
  type ReactNode,
} from 'react';
import type { GroupLineOpener } from '../../code/panel-actions.js';
import { isFile, type FileGroup, type GroupFile } from '../../model/file-groups.js';
import type { GroupLink } from '../../model/group-links.js';
import type { PickedLine } from '../../model/paths.js';
import { hasFrameOfPick } from '../../ui/frame.js';
import type { Size } from '../card-text.js';
import type { Box } from '../layout.js';
import { elementIdOf } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import { GlowOfPick } from '../pick/glow-of-pick.js';
import { useLightOnLines } from '../pick/light-of-pick.js';
import { LightOnLines, type MovingLight } from '../pick/moving-light.js';
import { FrameAtLineEnd, PointedLine } from '../pick/pointed-line.js';
import { PressableLine } from '../story-lines.js';
import { BoxLine, LineLayer, LineStrength } from './box-line.js';
import type { FileLine, GroupLayout, GroupLine, PlacedFile, PlacedGroup } from './group-layout.js';
import { shapeOf } from './line-shape.js';
import { plainLine, type LineOnMap, type LookOfLine, type PickOnGroups } from './pick-on-groups.js';

const FROM_THE_BOTTOM = [LineStrength.faint, LineStrength.further, LineStrength.full];

type Line = GroupLine | FileLine;

const nameOfEnd = (end: FileGroup | GroupFile): string =>
  isFile(end) ? end.path : elementIdOf({ group: end });

const keyOf = ({ link: { first, second } }: Line): string =>
  JSON.stringify([first, second].map(nameOfEnd));

function rectangle({ x, y, width, height }: Box): string {
  return `M${String(x)} ${String(y)}h${String(width)}v${String(height)}h${String(-width)}z`;
}

interface LinesToPressProps {
  /** Names what is cut out, which has to be another name for each part of the page. */
  clipId: string;
  area: Size;
  /** Nothing under them can be pressed. */
  boxes: readonly Box[];
  lines: readonly Line[];
  onOpenLine: GroupLineOpener;
  /** With the line that has the mouse, and with none once it has left. */
  onPoint: (line: Line | undefined) => void;
}

const LinesToPress = memo(
  ({
    clipId,
    area: { width, height },
    boxes,
    lines,
    onOpenLine,
    onPoint,
  }: LinesToPressProps): JSX.Element => (
    <>
      <clipPath id={clipId}>
        <path
          clipRule="evenodd"
          d={[{ x: 0, y: 0, width, height }, ...boxes].map(rectangle).join('')}
        />
      </clipPath>
      <g className="lines-to-press" clipPath={`url(#${clipId})`}>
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

type Drawn = Omit<LineOnMap, 'strength'> &
  Pick<GroupLine, 'points'> &
  Pick<GroupLink, 'isOldUse' | 'isThrough'>;

function drawnLine(
  line: Line,
  lookOf: LookOfLine | undefined,
): { drawn: Drawn; strength: LineStrength } {
  const { points, link } = line;
  const { isOldUse, isThrough } = link;
  const { strength, ...look } = (lookOf ?? plainLine)(line);

  return { drawn: { ...look, points, isOldUse, isThrough }, strength };
}

interface LayersOfLinesProps {
  /** Those of the map, or of one opened box. */
  lines: readonly Line[];
  lookOf: LookOfLine | undefined;
}

const LayersOfLines = memo(({ lines, lookOf }: LayersOfLinesProps): JSX.Element => {
  const shown = lines.map((line, index) => ({ index, ...drawnLine(line, lookOf) }));

  return (
    <>
      {FROM_THE_BOTTOM.map((layer) => (
        <LineLayer key={layer} strength={layer}>
          {shown
            .filter(({ strength }) => strength === layer)
            .map(({ index, drawn }) => (
              <BoxLine key={index} {...drawn} />
            ))}
        </LineLayer>
      ))}
    </>
  );
});

/** The one with the focus lies above the one under the mouse. */
function linesThatStandOut(
  lines: readonly Line[],
  { pointed, focused }: { pointed: Line | undefined; focused: Line['link'] | undefined },
): Line[] {
  return [
    ...(pointed === undefined || pointed.link === focused ? [] : [pointed]),
    ...lines.filter(({ link }) => link === focused),
  ];
}

type PlacedEnd = PlacedGroup | PlacedFile;

const endOf = (placed: PlacedEnd): FileGroup | GroupFile =>
  'group' in placed ? placed.group : placed.file;

interface PressableLinesProps<Placed extends PlacedEnd>
  extends LayersOfLinesProps, Pick<LinesToPressProps, 'clipId' | 'area' | 'onOpenLine'> {
  /** What the lines link. */
  boxes: readonly Placed[];
  /** Whether the pick gives it a frame, which one that stands out leaves as it is. */
  hasFrame: (placed: Placed) => boolean;
  focused: PickedLine['line'] | undefined;
  light: ComponentProps<typeof LightOnLines> | undefined;
  /** What is above the lines, and below the frames at the ends of one that stands out. */
  children?: ReactNode;
}

/** Of the map, or of one opened box. Which one has the mouse, only this part of the page knows. */
export const PressableLines = <Placed extends PlacedEnd>({
  clipId,
  area,
  boxes,
  hasFrame,
  lines,
  lookOf,
  focused,
  light,
  onOpenLine,
  children,
}: PressableLinesProps<Placed>): JSX.Element => {
  const [pointed, setPointed] = useState<Line>();
  const standing = linesThatStandOut(lines, { pointed, focused });
  const linked = new Set(standing.flatMap(({ link }) => [link.first, link.second]));

  useLayoutEffect(() => {
    setPointed(undefined);
  }, [lines]);

  return (
    <>
      <svg aria-hidden="true" className="story-lines" width={area.width} height={area.height}>
        <LayersOfLines lines={lines} lookOf={lookOf} />
        {standing.map((line) => (
          <PointedLine
            key={keyOf(line)}
            {...drawnLine(line, lookOf).drawn}
            hasFocus={line.link === focused}
          />
        ))}
        {light ? <LightOnLines {...light} /> : null}
        <LinesToPress
          clipId={clipId}
          area={area}
          boxes={boxes}
          lines={lines}
          onOpenLine={onOpenLine}
          onPoint={setPointed}
        />
      </svg>
      {children}
      {boxes
        .filter((placed) => linked.has(endOf(placed)) && !hasFrame(placed))
        .map((placed) => (
          <FrameAtLineEnd key={nameOfEnd(endOf(placed))} {...placed} />
        ))}
    </>
  );
};

interface LinesOfGroupsProps extends Pick<LinesToPressProps, 'onOpenLine'> {
  layout: GroupLayout;
  pick: PickOnGroups | undefined;
  moving: MovingLight | undefined;
  /** What is above the lines, and says which line has the focus. */
  children: (onFocusLine: (line: PickedLine['line'] | undefined) => void) => ReactNode;
}

export const LinesOfGroups = ({
  layout,
  pick,
  moving,
  onOpenLine,
  children,
}: LinesOfGroupsProps): JSX.Element => {
  const [focused, setFocused] = useState<PickedLine['line']>();
  const { groups, lines } = layout;
  const above = useMemo(() => children(setFocused), [children]);
  const { spot } = pick ?? {};
  const pickedBox = spot?.file === undefined && groups.find(({ group }) => group === spot?.group);
  const light = useLightOnLines(moving);

  return (
    <>
      {pickedBox ? <GlowOfPick place={pickedBox} kind={FrameKind.box} moving={moving} /> : null}
      <PressableLines
        clipId="beside-boxes"
        area={layout}
        boxes={groups}
        hasFrame={({ group }) => pick !== undefined && hasFrameOfPick(pick.looksOf(group).look)}
        lines={lines}
        lookOf={pick?.lookOfLine}
        focused={focused}
        light={light}
        onOpenLine={onOpenLine}
      >
        {above}
      </PressableLines>
    </>
  );
};
