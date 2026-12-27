import type { JSX } from 'react';
import type { FileGroup, GroupFile } from '../../model/file-groups.js';
import { SourceText } from '../../text/source-text.js';
import { GroupFrame } from '../../ui/frame.js';
import { CardMode } from '../card-text.js';
import { FileButton, type FileActions } from './file-button.js';
import type { PlacedGroup } from './group-layout.js';
import {
  NO_LINK_FOUND,
  cardCount,
  cardsWithWarning,
  groupLabel,
  groupTitle,
  wholeTitle,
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

interface GroupBoxProps extends FileActions {
  /** The map gives the box and each file its id, by which it finds them again. */
  id: string;
  fileIdOf: (file: GroupFile) => string;
  group: PlacedGroup;
  mode: CardMode;
  /** The path of the file whose code the panel shows. */
  openFile: string | undefined;
}

export const GroupBox = ({
  id,
  fileIdOf,
  group: { group, files, x, y, width, height },
  mode,
  openFile,
  onPress,
  onFocus,
}: GroupBoxProps): JSX.Element => {
  const isDetailed = mode === CardMode.detailed;

  return (
    <GroupFrame id={id} name={groupLabel(group)} place={{ left: x, top: y, width, height }}>
      <div aria-hidden="true" className={styles.strip}>
        <div className={styles.row}>
          <span className={styles.title}>
            <GroupName group={group} />
          </span>
          <span className={styles.end} data-is-detailed={isDetailed}>
            {cardCount(group)}
            <WarningCount count={cardsWithWarning(group)} isNumberShown={isDetailed} />
          </span>
        </div>
        {group.namedAfter === undefined ? <p className={styles.words}>{NO_LINK_FOUND}</p> : null}
      </div>
      {files.map((file) => (
        <FileButton
          key={file.file.path}
          id={fileIdOf(file.file)}
          file={file}
          mode={mode}
          isOpen={file.file.path === openFile}
          onPress={onPress}
          onFocus={onFocus}
        />
      ))}
    </GroupFrame>
  );
};
