import type { ComponentProps, JSX, ReactNode } from 'react';
import type { GroupSpot } from '../../model/file-groups.js';
import type { PlacedCode } from '../../model/placed-code.js';
import {
  getChangedPieces,
  countReviewed,
  isReviewed,
  type Reviewed,
} from '../../model/reviewed.js';
import { Checked } from '../../ui/check-box.js';
import { PLAIN, type FrameLook } from '../../ui/frame.js';
import { elementIdOf } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import { GlowOfPick } from '../pick/glow-of-pick.js';
import type { MovingLight } from '../pick/moving-light.js';
import { CardButton } from './card-button.js';
import type { FileActions } from './file-button.js';
import type { PlacedFile, PlacedGroup } from './group-layout.js';
import { MarkBox, getChecked, type MarkActions } from './mark-box.js';
import { OpenedFile } from './opened-file.js';
import type { LooksOfGroup } from './pick-on-groups.js';

type OfCards = Pick<ComponentProps<typeof CardButton>, 'onPress' | 'onFocus'>;

interface FilesInBoxProps extends FileActions, Pick<ComponentProps<typeof CardButton>, 'mode'> {
  /** An opened one. */
  box: PlacedGroup;
  looks: LooksOfGroup | undefined;
  pickedCard: PlacedCode | undefined;
  /** Whose code the panel shows. */
  openCard: PlacedCode | undefined;
  moving: MovingLight | undefined;
  ofCards: OfCards;
  reviewed: Reviewed;
  ofMarks: MarkActions;
  /** For the keyboard, after the cards of a file. */
  lineStopsOf: (file: PlacedFile) => ReactNode;
}

interface CardAndMarkProps
  extends
    Pick<FilesInBoxProps, 'mode' | 'reviewed' | 'ofCards' | 'ofMarks'>,
    Pick<GroupSpot, 'group' | 'file'>,
    Pick<ComponentProps<typeof CardButton>, 'card' | 'isOpen'> {
  look: FrameLook;
}

const CardAndMark = ({
  group,
  file,
  card: placed,
  reviewed,
  ofCards,
  ofMarks,
  ...ofCard
}: CardAndMarkProps): JSX.Element => {
  const { card } = placed.content;
  const { code } = card.node;

  return (
    <>
      <CardButton id={elementIdOf({ group, file, card })} card={placed} {...ofCard} {...ofCards} />
      {code.piece === undefined ? null : (
        <MarkBox
          {...{ group, file }}
          card={placed}
          checked={isReviewed(code, reviewed) ? Checked.all : Checked.none}
          {...ofMarks}
        />
      )}
    </>
  );
};

/** The opened files of a box, with their cards, in the order of Tab. */
export const FilesInBox = ({
  box: { group, files },
  looks,
  pickedCard,
  openCard,
  mode,
  moving,
  ofCards,
  reviewed,
  ofMarks,
  lineStopsOf,
  ...actions
}: FilesInBoxProps): JSX.Element => {
  const { lookOfFile = () => PLAIN, lookOfCard = () => PLAIN } = looks ?? {};

  return (
    <>
      {files.map((placed) => {
        const { file, cards = [] } = placed;
        const count = countReviewed(getChangedPieces(file.cards), reviewed);
        const picked = cards.find(({ content }) => content.card === pickedCard);

        return (
          <OpenedFile
            key={file.path}
            id={elementIdOf({ group, file })}
            file={placed}
            mode={mode}
            look={lookOfFile(file)}
            reviewed={count}
            checkBox={
              count.all === 0 ? null : (
                <MarkBox {...{ group, file }} checked={getChecked(count)} {...ofMarks} />
              )
            }
            behind={picked && <GlowOfPick place={picked} kind={FrameKind.card} moving={moving} />}
            {...actions}
          >
            {cards.map((each) => (
              <CardAndMark
                key={elementIdOf({ group, file, card: each.content.card })}
                {...{ group, file, mode, reviewed, ofCards, ofMarks }}
                card={each}
                isOpen={each.content.card === openCard}
                look={lookOfCard(each.content.card)}
              />
            ))}
            {lineStopsOf(placed)}
          </OpenedFile>
        );
      })}
    </>
  );
};
