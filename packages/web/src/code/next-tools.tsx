import { useRef, type ComponentProps, type JSX } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { findCardBeside, findFirstLeft } from '../model/next-card.js';
import type { Picked } from '../model/paths.js';
import type { PlacedCode } from '../model/placed-code.js';
import type { Review } from '../model/review.js';
import { markReviewed } from '../model/reviewed.js';
import { Turn } from '../model/turn.js';
import { CodeName } from '../text/code-text.js';
import { IconButton } from '../ui/icon-button.js';
import { Icon, IconSign } from '../ui/icons.js';
import { Joined } from '../ui/joined.js';
import { KeptRoom } from '../ui/kept-room.js';
import { Tool, Tools } from '../ui/tool.js';
import { Tooltip } from '../ui/tooltip.js';
import { findNextToRead, locateReviewer, type Whereabouts } from './going-on.js';
import { goToCard } from './panel-actions.js';

const ALL_REVIEWED = 'All reviewed';
const NEXT_AND_MARK = 'Next, and mark as reviewed';

interface MainButtonProps extends Pick<Whereabouts, 'isAtStart'> {
  isAllReviewed: boolean;
  doesMark: boolean;
  onPress: () => void;
}

function getButtonWords({ isAllReviewed, isAtStart }: MainButtonProps): string {
  if (isAllReviewed) {
    return ALL_REVIEWED;
  }

  return isAtStart ? 'Start' : 'Next';
}

const MainButton = (props: MainButtonProps): JSX.Element => {
  const { isAllReviewed, doesMark, onPress } = props;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hasTick = doesMark && !isAllReviewed;

  return (
    <>
      <Tool
        ref={buttonRef}
        isMain={!isAllReviewed}
        isOff={isAllReviewed}
        countsOnce
        onPress={onPress}
        {...(hasTick ? { name: NEXT_AND_MARK } : {})}
      >
        <KeptRoom longest={ALL_REVIEWED}>
          {hasTick ? <Icon sign={IconSign.tick} /> : null}
          {getButtonWords(props)}
        </KeptRoom>
      </Tool>
      {hasTick ? <Tooltip of={buttonRef}>{NEXT_AND_MARK}</Tooltip> : null}
    </>
  );
};

export type GoingOnMemory = Pick<
  PageMemory,
  'panel' | 'change' | 'changePanel' | 'reviewed' | 'changeReviewed'
>;

interface ArrowProps extends Pick<ComponentProps<typeof IconButton>, 'icon' | 'name' | 'isMain'> {
  /** Without it the arrow is off. */
  card: PlacedCode | undefined;
  onGoTo: (card: PlacedCode) => void;
}

const Arrow = ({ card, onGoTo, ...button }: ArrowProps): JSX.Element => (
  <IconButton
    {...button}
    {...(card && { more: <CodeName symbol={card.node.code.symbol} /> })}
    isOff={card === undefined}
    countsOnce
    onPress={() => {
      if (card !== undefined) {
        onGoTo(card);
      }
    }}
  />
);

interface NextToolsProps {
  review: Review;
  picked: Picked | undefined;
  memory: GoingOnMemory;
  onGoTo?: (card: PlacedCode) => void;
}

/** To go through the change card by card. It says the same wherever it is. */
export const NextTools = ({ review, picked, memory, onGoTo }: NextToolsProps): JSX.Element => {
  const { panel, reviewed, changeReviewed } = memory;
  const { cards } = review;
  const here = locateReviewer(review, picked, panel);
  const { from, startIn, toMark, isAtStart } = here;
  const isAllReviewed = findFirstLeft(cards, undefined, reviewed) === undefined;

  const goTo = (card: PlacedCode, isStart = false): void => {
    goToCard(review, memory, { ...card, isStart });
    onGoTo?.(card);
  };

  return (
    <Tools title="Go through the change" isTitleUnseen>
      <Arrow
        icon={IconSign.back}
        name="Previous"
        card={from && findCardBeside(cards, from, Turn.previous)}
        onGoTo={goTo}
      />
      <Joined>
        <MainButton
          isAtStart={isAtStart}
          isAllReviewed={isAllReviewed}
          doesMark={toMark !== undefined}
          onPress={() => {
            const next = findNextToRead(review, here, reviewed);

            if (toMark !== undefined) {
              changeReviewed((before) => markReviewed(before, toMark));
            }

            if (next !== undefined) {
              goTo(next, isAtStart);
            }
          }}
        />
        <Arrow
          icon={IconSign.next}
          name="Next, without a mark"
          isMain={!isAllReviewed}
          card={findCardBeside(from === undefined ? (startIn ?? cards) : cards, from, Turn.next)}
          onGoTo={goTo}
        />
      </Joined>
    </Tools>
  );
};
