import type { JSX } from 'react';
import type { GroupLineOpener } from '../../code/panel-actions.js';
import type { PickedLine } from '../../model/paths.js';
import { hasFrameOfPick } from '../../ui/frame.js';
import { elementIdOf } from '../map-state.js';
import { useLightOnLines } from '../pick/light-of-pick.js';
import type { MovingLight } from '../pick/moving-light.js';
import type { PlacedGroup } from './group-layout.js';
import { PressableLines } from './lines-of-groups.js';
import type { LooksOfGroup } from './pick-on-groups.js';

export interface LinesInBoxProps {
  /** An opened one. */
  box: PlacedGroup;
  looks: LooksOfGroup | undefined;
  moving: MovingLight | undefined;
  /** The one with the focus of the keyboard. */
  focused: PickedLine['line'] | undefined;
  onOpenLine: GroupLineOpener;
}

const NO_LINES: NonNullable<PlacedGroup['lines']> = [];

/** Between the files of a box, counted from its corner. */
export const LinesInBox = ({
  box,
  looks,
  moving,
  focused,
  onOpenLine,
}: LinesInBoxProps): JSX.Element => {
  const { group, files, lines = NO_LINES } = box;
  const light = useLightOnLines(moving, group);

  return (
    <PressableLines
      clipId={`${elementIdOf({ group })}-beside-files`}
      area={box}
      boxes={files}
      hasFrame={({ file }) => looks !== undefined && hasFrameOfPick(looks.lookOfFile(file))}
      lines={lines}
      lookOf={looks?.lookOfLine}
      focused={focused}
      light={light && light.light.lines.length > 0 ? light : undefined}
      onOpenLine={onOpenLine}
    />
  );
};
