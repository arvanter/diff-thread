import { memo, type JSX } from 'react';
import type { PlacedCode } from '../../model/placed-code.js';
import { CardFrame, FrameState, PLAIN, isSameLook, type FrameLook } from '../../ui/frame.js';
import { LineCounts } from '../../ui/line-counts.js';
import { STROKE } from '../../ui/values.js';
import { CardMode } from '../card-text.js';
import { LineEnd } from '../pick/line-end.js';
import { DetailKind, labelInBox, type CardDetail } from './card-in-box.js';
import type { PlacedCardInBox } from './file-shapes.js';
import { NameInBox } from './name-in-box.js';
import { WarningCount } from './warning-count.js';
import styles from './card-button.module.css';

const Detail = ({ detail }: { detail: CardDetail }): JSX.Element =>
  detail.kind === DetailKind.lines ? (
    <span className={styles.detail}>
      <LineCounts lines={detail.lines} />
    </span>
  ) : (
    <span className={styles.detail} data-is-warning={detail.isWarning}>
      {detail.words}
    </span>
  );

interface CardButtonProps {
  id: string;
  card: PlacedCardInBox;
  mode: CardMode;
  /** Whether the panel shows its code. */
  isOpen: boolean;
  look?: FrameLook;
  /** Two that stay the same functions spare drawing the card again with every change of the map. */
  onPress: (card: PlacedCode) => void;
  onFocus: (card: PlacedCode, button: Element) => void;
}

const Card = ({
  id,
  card: { content, x, y, width, height },
  mode,
  isOpen,
  look = PLAIN,
  onPress,
  onFocus,
}: CardButtonProps): JSX.Element => (
  <CardFrame
    id={id}
    name={labelInBox(content, mode, look)}
    kind={content.kind}
    place={{ left: x - STROKE.frame, top: y - STROKE.frame, width, height }}
    hasFact={undefined}
    isOnPath={undefined}
    isOpen={isOpen}
    describedBy={undefined}
    look={look}
    onPress={() => {
      onPress(content.card);
    }}
    onFocus={(button) => {
      onFocus(content.card, button);
    }}
  >
    <span aria-hidden="true" className={styles.face}>
      <span className={styles.row}>
        <NameInBox {...content.title} kind={content.kind} state={look.state} />
        <WarningCount count={content.hasWarning ? 1 : 0} isNumberShown={false} />
      </span>
      {mode === CardMode.detailed ? (
        <span className={styles.details}>
          {content.details.map((detail, index) => (
            <Detail key={index} detail={detail} />
          ))}
        </span>
      ) : null}
    </span>
    {look.state === FrameState.lit ? <LineEnd way={look.way} /> : null}
  </CardFrame>
);

function saysTheSame(before: CardButtonProps, after: CardButtonProps): boolean {
  const names = Object.keys({ ...before, ...after }) as (keyof CardButtonProps)[];

  return names.every((name) =>
    name === 'look'
      ? isSameLook(before.look ?? PLAIN, after.look ?? PLAIN)
      : before[name] === after[name],
  );
}

/** Stands in the frame of its file, inside the line of that. */
export const CardButton = memo(Card, saysTheSame);
