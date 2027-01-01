import { memo, type JSX } from 'react';
import type { GroupFile } from '../../model/file-groups.js';
import { hasWarning } from '../../model/map-facts.js';
import type { PlacedCode } from '../../model/placed-code.js';
import { getChangedCards } from '../../model/reviewed.js';
import { numberInWords } from '../../text/amounts.js';
import { visible } from '../../text/visible.js';
import { CardFrame, FrameState, PLAIN, type FrameLook } from '../../ui/frame.js';
import { LineCounts } from '../../ui/line-counts.js';
import { STROKE } from '../../ui/values.js';
import { CardMode } from '../card-text.js';
import { Cut } from '../cut.js';
import type { Box } from '../layout.js';
import { FrameKind } from '../pick/frame.js';
import { GlowOfPick } from '../pick/glow-of-pick.js';
import { LineEnd } from '../pick/line-end.js';
import type { MovingLight } from '../pick/moving-light.js';
import { ROW_HEIGHTS, hasRing, hasSquares, getRoomBesideName } from './box-sizes.js';
import { isDrawnTheSame } from './drawn-the-same.js';
import { findSquare, type PlacedFile } from './group-layout.js';
import { cardCount, fileLabel, kindOfFile } from './group-text.js';
import { Square } from './square.js';
import { WarningCount } from './warning-count.js';
import styles from './file-button.module.css';

type OfFile = Pick<PlacedFile, 'file'>;

const CompactNumbers = ({ file }: OfFile): JSX.Element => (
  <span className={styles.end}>
    <span className={styles.cards}>{numberInWords(file.cards.length)}</span>
    <WarningCount count={file.cardsWithWarning} isNumberShown={false} />
  </span>
);

const DetailedNumbers = ({ file }: OfFile): JSX.Element => (
  <span className={styles.row}>
    <span className={styles.cards}>{cardCount(file)}</span>
    {file.isUnchanged ? null : <LineCounts lines={file.lines} />}
    <span className={styles.end}>
      <WarningCount count={file.cardsWithWarning} isNumberShown />
    </span>
  </span>
);

const BesideName = ({ file }: OfFile): JSX.Element | null => {
  const width = getRoomBesideName(file);

  return width === 0 ? null : (
    <span className={styles.end} style={{ width }}>
      {hasRing(file) ? <WarningCount count={1} isNumberShown={false} /> : null}
    </span>
  );
};

const toInsideOfFrame = ({ x, y, ...size }: Box): Box => ({
  x: x - STROKE.frame,
  y: y - STROKE.frame,
  ...size,
});

interface PickOnFile {
  /** One of its cards that is picked, whose square has the glow. */
  pickedCard?: PlacedCode | undefined;
  moving?: MovingLight | undefined;
}

interface SquaresProps extends PickOnFile {
  file: PlacedFile;
  marks: readonly boolean[];
}

const Squares = ({
  file: { file, squares = [] },
  marks,
  pickedCard,
}: SquaresProps): JSX.Element[] => {
  const changed = getChangedCards(file.cards);

  return squares.map((square, index) => {
    const card = changed[index];

    return (
      <Square
        key={index}
        place={toInsideOfFrame(square)}
        isReviewed={marks[index] === true}
        hasWarning={card !== undefined && hasWarning(card.node)}
        isPicked={card !== undefined && card === pickedCard}
      />
    );
  });
};

const GlowOnFile = ({
  file,
  pickedCard,
  moving,
}: PickOnFile & Pick<SquaresProps, 'file'>): JSX.Element | null => {
  const square = pickedCard && findSquare(file, pickedCard);

  return square === undefined ? null : (
    <span className={styles.glow}>
      <GlowOfPick place={toInsideOfFrame(square)} kind={FrameKind.square} moving={moving} />
    </span>
  );
};

export interface FileActions {
  onPress: (file: GroupFile) => void;
  onFocus: (file: GroupFile, button: Element) => void;
}

interface FileButtonProps extends FileActions, PickOnFile {
  id: string;
  file: PlacedFile;
  mode: CardMode;
  /** Whether the panel shows code of it. */
  isOpen: boolean;
  look?: FrameLook;
  /** Whether each changed card was reviewed, in reading order. None is while it is absent. */
  marks?: readonly boolean[];
}

const NO_MARKS: readonly boolean[] = [];

interface FaceProps extends SquaresProps {
  mode: CardMode;
}

const FileFace = ({ file: placed, mode, marks, ...ofPick }: FaceProps): JSX.Element => {
  const { file, name, height } = placed;
  const isInSquares = hasSquares(file);

  return (
    <span aria-hidden="true" className={styles.face} data-has-rows={height > ROW_HEIGHTS[mode]}>
      <GlowOnFile file={placed} {...ofPick} />
      <span className={styles.row}>
        <span className={styles.name}>
          <Cut text={{ shown: name, whole: visible(file.path) }} />
        </span>
        {isInSquares ? <BesideName file={file} /> : null}
        {!isInSquares && mode === CardMode.compact ? <CompactNumbers file={file} /> : null}
      </span>
      {isInSquares && mode === CardMode.detailed ? (
        <span className={styles.row}>
          <LineCounts lines={file.lines} />
        </span>
      ) : null}
      {!isInSquares && mode === CardMode.detailed ? <DetailedNumbers file={file} /> : null}
      <Squares file={placed} marks={marks} {...ofPick} />
    </span>
  );
};

const File = ({
  id,
  file: placed,
  mode,
  isOpen,
  look = PLAIN,
  marks = NO_MARKS,
  pickedCard,
  moving,
  onPress,
  onFocus,
}: FileButtonProps): JSX.Element => {
  const { file, x, y, width, height } = placed;
  const reviewed = {
    count: marks.filter(Boolean).length,
    all: getChangedCards(file.cards).length,
  };

  return (
    <CardFrame
      id={id}
      name={fileLabel(file, { mode, look, reviewed, pickedCard })}
      kind={kindOfFile(file)}
      place={{ left: x - STROKE.frame, top: y - STROKE.frame, width, height }}
      hasFact={undefined}
      isOnPath={undefined}
      isOpen={isOpen}
      describedBy={undefined}
      look={look}
      onPress={() => {
        onPress(file);
      }}
      onFocus={(button) => {
        onFocus(file, button);
      }}
    >
      <FileFace {...{ mode, marks, pickedCard, moving }} file={placed} />
      {look.state === FrameState.lit ? <LineEnd way={look.way} /> : null}
    </CardFrame>
  );
};

/** Stands in the frame of its group, inside the line of that. */
export const FileButton = memo(File, isDrawnTheSame);
