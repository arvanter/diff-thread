import type { ComponentProps, JSX, ReactNode } from 'react';
import type { PlacedCode } from '../../model/placed-code.js';
import { PLAIN } from '../../ui/frame.js';
import { elementIdOf } from '../map-state.js';
import { FrameKind } from '../pick/frame.js';
import { GlowOfPick } from '../pick/glow-of-pick.js';
import type { MovingLight } from '../pick/moving-light.js';
import { CardButton } from './card-button.js';
import type { FileActions } from './file-button.js';
import type { PlacedFile, PlacedGroup } from './group-layout.js';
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
  /** For the keyboard, after the cards of a file. */
  lineStopsOf: (file: PlacedFile) => ReactNode;
}

/** The opened files of a box, with their cards, in the order of Tab. */
export const FilesInBox = ({
  box: { group, files },
  looks,
  pickedCard,
  openCard,
  mode,
  moving,
  ofCards,
  lineStopsOf,
  ...actions
}: FilesInBoxProps): JSX.Element => {
  const { lookOfFile = () => PLAIN, lookOfCard = () => PLAIN } = looks ?? {};

  return (
    <>
      {files.map((placed) => {
        const { file, cards = [] } = placed;
        const picked = cards.find(({ content }) => content.card === pickedCard);

        return (
          <OpenedFile
            key={file.path}
            id={elementIdOf({ group, file })}
            file={placed}
            mode={mode}
            look={lookOfFile(file)}
            behind={picked && <GlowOfPick place={picked} kind={FrameKind.card} moving={moving} />}
            {...actions}
          >
            {cards.map((each) => {
              const { card } = each.content;
              const id = elementIdOf({ group, file, card });

              return (
                <CardButton
                  key={id}
                  id={id}
                  card={each}
                  mode={mode}
                  isOpen={card === openCard}
                  look={lookOfCard(card)}
                  {...ofCards}
                />
              );
            })}
            {lineStopsOf(placed)}
          </OpenedFile>
        );
      })}
    </>
  );
};
