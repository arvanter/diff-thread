import type { JSX, PointerEvent } from 'react';
import type { LineOpener } from '../code/panel-actions.js';
import { isSecondPress, keepFocusOnSecondPress } from '../ui/second-press.js';
import type { Drawing, PlacedLink, PlacedStory } from './layout.js';

export const LineKind = {
  read: 'read',
  /** Between two cards, and not part of the reading order. */
  other: 'other',
} as const;

export type LineKind = (typeof LineKind)[keyof typeof LineKind];

/** For the legend. */
export const LINE_SAMPLE: Drawing = { line: 'M1 7H24', head: 'M32 7l-9 -5v10z' };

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

interface PressableLineProps extends Pick<Drawing, 'line'> {
  onPress: () => void;
  /** Says when the mouse comes, and when it goes. */
  onPoint?: (isThere: boolean) => void;
}

/** Not for a finger: nothing would say that it is gone. A mouse that rests where a line is drawn anew doesn’t enter it. */
const toldTo =
  (onPoint: PressableLineProps['onPoint'], isThere: boolean) =>
  ({ pointerType }: PointerEvent): void => {
    if (pointerType !== 'touch') {
      onPoint?.(isThere);
    }
  };

/** Wide enough to press, with the mouse alone. */
export const PressableLine = ({ line, onPress, onPoint }: PressableLineProps): JSX.Element => (
  <path
    className="pressable-line"
    d={line}
    onPointerEnter={toldTo(onPoint, true)}
    onPointerMove={toldTo(onPoint, true)}
    onPointerLeave={toldTo(onPoint, false)}
    onMouseDown={keepFocusOnSecondPress}
    onClick={(event) => {
      if (!isSecondPress(event)) {
        onPress();
      }
    }}
  />
);

interface StoryLinesProps {
  story: PlacedStory;
  areOthersShown: boolean;
  onOpenLine: LineOpener;
}

export const StoryLines = ({
  story: { width, height, steps, others, tree },
  areOthersShown,
  onOpenLine,
}: StoryLinesProps): JSX.Element => (
  <svg aria-hidden="true" className="story-lines" width={width} height={height}>
    {areOthersShown ? <Lines kind={LineKind.other} links={others} /> : null}
    <Lines kind={LineKind.read} links={steps} />
    {[...steps, ...(areOthersShown ? others : [])].map((link) => (
      <PressableLine
        key={`${link.from.id} ${link.to.id}`}
        line={link.line}
        onPress={() => {
          onOpenLine(link, tree.story.number);
        }}
      />
    ))}
  </svg>
);
