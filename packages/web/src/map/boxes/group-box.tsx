import type { JSX, ReactNode } from 'react';
import type { FileGroup, GroupFile } from '../../model/file-groups.js';
import type { PlacedCode } from '../../model/placed-code.js';
import { NOTHING_REVIEWED, getChangedPieces, type Reviewed } from '../../model/reviewed.js';
import { SourceText } from '../../text/source-text.js';
import { GroupFrame, PLAIN, type FrameLook } from '../../ui/frame.js';
import { isSecondPress, keepFocusOnSecondPress } from '../../ui/second-press.js';
import { CardMode } from '../card-text.js';
import type { MovingLight } from '../pick/moving-light.js';
import { FileButton, type FileActions } from './file-button.js';
import type { PlacedGroup } from './group-layout.js';
import {
  NO_LINK_FOUND,
  cardCount,
  cardsWithWarning,
  furtherOnOnly,
  groupLabel,
  groupTitle,
  titleLabel,
  wholeTitle,
  type GroupLook,
} from './group-text.js';
import { WarningCount } from './warning-count.js';
import styles from './group-box.module.css';

const GroupName = ({ group }: { group: FileGroup }): JSX.Element => {
  const { part, name } = groupTitle(group);

  if (group.namedAfter === undefined) {
    return <span className={styles.name}>{name.whole}</span>;
  }

  return (
    <span className={styles.name} title={wholeTitle(group)}>
      {part === undefined ? null : <span className={styles.part}>{part} </span>}
      <SourceText>{name.shown}</SourceText>
    </span>
  );
};

export interface TitleActions {
  onPress: (group: FileGroup) => void;
  onFocus: (group: FileGroup, button: Element) => void;
}

interface TitleProps {
  id: string;
  group: FileGroup;
  look: GroupLook;
  actions: TitleActions | undefined;
}

const Title = ({ id, group, look, actions }: TitleProps): JSX.Element =>
  actions === undefined ? (
    <span className={styles.title}>
      <GroupName group={group} />
    </span>
  ) : (
    <button
      type="button"
      id={id}
      className={styles.title}
      aria-label={titleLabel(group, look)}
      data-picks-box
      onMouseDown={keepFocusOnSecondPress}
      onClick={(event) => {
        if (!isSecondPress(event)) {
          actions.onPress(group);
        }
      }}
      onFocus={({ currentTarget }) => {
        actions.onFocus(group, currentTarget);
      }}
    >
      <GroupName group={group} />
    </button>
  );

interface NumbersProps {
  group: FileGroup;
  look: GroupLook;
  isDetailed: boolean;
}

const Numbers = ({ group, look, isDetailed }: NumbersProps): JSX.Element => {
  const furtherOn = furtherOnOnly(look);

  return (
    <span aria-hidden="true" className={styles.end} data-is-detailed={isDetailed}>
      {furtherOn ?? cardCount(group)}
      {furtherOn === undefined ? (
        <WarningCount count={cardsWithWarning(group)} isNumberShown={isDetailed} />
      ) : null}
    </span>
  );
};

interface GroupBoxProps extends FileActions {
  /** The map gives the box and each file its id, by which it finds them again. */
  id: string;
  fileIdOf: (file: GroupFile) => string;
  group: PlacedGroup;
  mode: CardMode;
  /** The path of the file whose code the panel shows. */
  openFile: string | undefined;
  look?: GroupLook;
  lookOfFile?: (file: GroupFile) => FrameLook;
  reviewed?: Reviewed;
  /** In a closed box, where its square has the glow. */
  pickedCard?: PlacedCode | undefined;
  moving?: MovingLight | undefined;
  /** Without it the title is no button. With it that has the id, because it gets the focus. */
  title?: TitleActions;
  /** On its corner, after its title in the order of Tab. */
  button?: ReactNode;
  /** Such as the glow of a picked file. It is cut off at the edge of the box. */
  behind?: ReactNode;
  /** For the keyboard, after its files. */
  lineStops?: ReactNode;
  /** The files of an opened box, in place of the buttons for them. */
  children?: ReactNode;
}

export const GroupBox = ({
  id,
  fileIdOf,
  group: { group, files, x, y, width, height },
  mode,
  openFile,
  look = PLAIN,
  lookOfFile = () => PLAIN,
  reviewed = NOTHING_REVIEWED,
  pickedCard,
  moving,
  title,
  button,
  behind,
  lineStops,
  children,
  onPress,
  onFocus,
}: GroupBoxProps): JSX.Element => (
  <GroupFrame
    id={title === undefined ? id : undefined}
    name={groupLabel(group)}
    place={{ left: x, top: y, width, height }}
    look={look}
  >
    {behind === undefined ? null : (
      <div aria-hidden="true" className={styles.behind} data-is-behind>
        {behind}
      </div>
    )}
    <div aria-hidden={title === undefined ? true : undefined} className={styles.strip}>
      <div className={styles.row}>
        <Title id={id} group={group} look={look} actions={title} />
        <Numbers group={group} look={look} isDetailed={mode === CardMode.detailed} />
      </div>
      {group.namedAfter === undefined ? (
        <p aria-hidden="true" className={styles.words}>
          {NO_LINK_FOUND}
        </p>
      ) : null}
    </div>
    {button}
    {children ??
      files.map((file) => (
        <FileButton
          key={file.file.path}
          id={fileIdOf(file.file)}
          file={file}
          mode={mode}
          isOpen={file.file.path === openFile}
          look={lookOfFile(file.file)}
          marks={getChangedPieces(file.file.cards).map((piece) => reviewed.has(piece))}
          {...(pickedCard && file.file.cards.includes(pickedCard) && { pickedCard, moving })}
          onPress={onPress}
          onFocus={onFocus}
        />
      ))}
    {lineStops}
  </GroupFrame>
);
