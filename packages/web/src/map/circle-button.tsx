import type { JSX } from 'react';
import { circleInWords, plainWords } from '../text/code-words.js';
import type { CodeRef } from '../model/code-refs.js';
import { PickedKind, type Picked } from '../model/paths.js';
import { ChipButton } from '../ui/chip.js';
import { ROW_HEIGHTS, RowKind } from './card-text.js';
import { CIRCLE_ARROW, CIRCLE_LINE_HEIGHT, circleTitle, type CircleLine } from './circle-text.js';
import { Cut } from './cut.js';
import type { Box } from './layout.js';

const Line = ({ line }: { line: CircleLine }): JSX.Element => (
  <span className="circle-line" style={{ height: CIRCLE_LINE_HEIGHT }}>
    {'words' in line ? (
      line.words
    ) : (
      <>
        {line.isStart ? null : CIRCLE_ARROW}
        <Cut text={line.name} />
      </>
    )}
  </span>
);

interface CircleButtonProps {
  circles: readonly (readonly CodeRef[])[];
  lines: readonly CircleLine[];
  box: Box;
  picked: Picked | undefined;
  isDimmed: boolean;
  onOpen: (circle: readonly CodeRef[]) => void;
  onFocus: (button: Element) => void;
}

export const CircleButton = ({
  circles,
  lines,
  box,
  picked,
  isDimmed,
  onOpen,
  onFocus,
}: CircleButtonProps): JSX.Element => {
  const { x, y, width, height } = box;
  const [first] = circles;
  const isPicked = picked?.kind === PickedKind.circle && circles.includes(picked.circle);
  const words = circles.map((circle) => plainWords(circleInWords(circle))).join('; ');

  return (
    <ChipButton
      name={`${circleTitle(circles.length)}: ${words}`}
      style={{ left: x, top: y, width, height, paddingTop: ROW_HEIGHTS[RowKind.warning] }}
      isOn={isPicked}
      isDimmed={isDimmed}
      onPress={() => {
        if (first !== undefined) {
          onOpen(first);
        }
      }}
      onFocus={onFocus}
    >
      {lines.map((line, index) => (
        <Line key={index} line={line} />
      ))}
    </ChipButton>
  );
};
