import { useId, type JSX } from 'react';
import { amountReviewed } from '../text/amounts.js';
import { nodesOf, type Folder, type FolderSpot, type FolderUse } from '../model/folders.js';
import { countWithFact } from '../model/map-facts.js';
import { countReviewed, isReviewed, type Reviewed } from '../model/reviewed.js';
import { BoxCount } from '../ui/box-count.js';
import { Chip, ChipKind } from '../ui/chip.js';
import { isSecondPress } from '../ui/second-press.js';
import { Tool } from '../ui/tool.js';
import { BoxSize, SizeLine } from './box-size.js';
import { BoxTitle } from './box-title.js';
import { TITLE_LINE_HEIGHT, cardsWith, whatIsOnPath } from './box-text.js';
import { Card, type CardActions } from './card.js';
import { Cut } from './cut.js';
import type { PlacedFolder, PlacedUse } from './folder-layout.js';
import {
  folderLabel,
  folderTitle,
  otherCodeIn,
  labelOfUse,
  textOfUse,
  usesLabel,
} from './folder-text.js';
import { elementIdOf, factMark, isUsePicked, type MapState } from './map-state.js';
import { NameLines } from './name-lines.js';
import type { PathOnFolders } from './path-on-folders.js';

interface FolderBoxProps extends Pick<CardActions, 'onOpen'> {
  placed: PlacedFolder;
  state: MapState;
  /** Absent while nothing is followed. */
  path: PathOnFolders | undefined;
  reviewed: Reviewed;
  /** The card whose code is open beside the map. */
  openedCard: string | undefined;
  onToggle: (folder: Folder) => void;
  onToggleUse: (use: FolderUse) => void;
  onFocus: (spot: FolderSpot, element: Element) => void;
  onFocusUse: (row: PlacedUse, element: Element) => void;
}

const FolderTitle = ({ folder }: { folder: Folder }): JSX.Element => {
  const { part, lines, whole } = folderTitle(folder);

  return (
    <NameLines
      part={part}
      lines={lines}
      whole={whole}
      lineHeight={TITLE_LINE_HEIGHT}
      isOurs={folder.path === ''}
    />
  );
};

type FolderSizeProps = Pick<FolderBoxProps, 'placed' | 'state' | 'path'>;

const FolderSize = ({
  placed: { folder, isOpen },
  state: { shownFact },
  path,
}: FolderSizeProps): JSX.Element => {
  const { pieces, lines } = folder;
  const nodes = nodesOf(folder);
  const countedFact = isOpen || path !== undefined ? undefined : shownFact;

  if (path?.closedFolders.has(folder) === true) {
    return (
      <>{whatIsOnPath(path.piecesIn.get(folder), { pieces, nodes: path.nodesOnIt(folder) })}</>
    );
  }

  return pieces.length === 0 && countedFact === undefined ? (
    <>{otherCodeIn(folder)}</>
  ) : (
    <BoxSize pieces={pieces} lines={lines} nodes={nodes} countedFact={countedFact} />
  );
};

interface UseRowProps extends Pick<FolderBoxProps, 'state' | 'onToggleUse' | 'onFocusUse'> {
  row: PlacedUse;
  /** Whether its folder is marked as without what “Show only” shows. An open one never is. */
  isLeftOut: boolean;
}

const UseRow = ({ row, state, isLeftOut, onToggleUse, onFocusUse }: UseRowProps): JSX.Element => {
  const { use, x, y, width, height } = row;
  const { verb, path, count } = textOfUse(use);
  const isOn = isUsePicked(state, use);

  return (
    <li>
      <Tool
        name={labelOfUse(use)}
        isSmall
        isFullRow
        isOn={isOn}
        isDimmed={!isOn && (isLeftOut || state.picked !== undefined)}
        place={{ left: x, top: y, width, height }}
        onPress={(event) => {
          if (!isSecondPress(event)) {
            onToggleUse(use);
          }
        }}
        onFocus={(button) => {
          onFocusUse(row, button);
        }}
      >
        {verb} {use.to.path === '' ? path.whole : <Cut text={path} />}: {count}
      </Tool>
    </li>
  );
};

const FolderCards = ({
  placed: { folder, cards },
  state,
  path,
  reviewed,
  openedCard,
  onOpen,
  onFocus,
}: FolderBoxProps): JSX.Element => {
  const placedCard = new Map(cards.map((card) => [card.node, card]));

  return (
    <>
      {folder.cards.map(({ node, story }) => {
        const card = placedCard.get(node);

        return card === undefined ? null : (
          <Card
            key={node.id}
            card={card}
            storyNumber={story}
            state={state}
            isOnPath={path?.cards.has(node.id)}
            isOpened={node.id === openedCard}
            isReviewed={isReviewed(node.code, reviewed)}
            otherLinks={[]}
            onOpen={onOpen}
            onFocus={(_, element) => {
              onFocus({ folder, card: node.id }, element);
            }}
          />
        );
      })}
    </>
  );
};

type BoxMarks = Partial<Record<'data-has-fact' | 'data-is-on-path', boolean | undefined>>;

/** What marks a closed box; an open one has the marks on its cards. */
function marksOf({ placed, state, path }: FolderSizeProps): BoxMarks {
  const { folder, isOpen } = placed;
  const { shownFact } = state;

  return isOpen
    ? {}
    : {
        'data-has-fact': factMark(
          state,
          shownFact !== undefined && countWithFact(nodesOf(folder), shownFact) > 0,
        ),
        'data-is-on-path': path?.closedFolders.has(folder),
      };
}

export const FolderBox = (props: FolderBoxProps): JSX.Element => {
  const { placed, state, path, reviewed, onToggle, onFocus } = props;
  const { folder, uses, isOpen, x, y, width, height } = placed;
  const [aboutId, countId] = [useId(), useId()];
  const hasCount = reviewed.size > 0 && folder.pieces.length > 0;
  const marks = marksOf(props);

  return (
    <div
      className="story-box folder-box"
      data-open={isOpen}
      {...marks}
      style={{ left: x, top: y, width, height }}
    >
      <BoxTitle
        id={elementIdOf({ folder })}
        label={folderLabel(folder)}
        isOpen={isOpen}
        aboutIds={[aboutId, ...(hasCount ? [countId] : [])]}
        onToggle={() => {
          onToggle(folder);
        }}
        onFocus={(title) => {
          onFocus({ folder }, title);
        }}
      >
        <FolderTitle folder={folder} />
      </BoxTitle>
      {hasCount ? (
        <BoxCount id={countId}>{amountReviewed(countReviewed(folder.pieces, reviewed))}</BoxCount>
      ) : null}
      <div id={aboutId}>
        <SizeLine>
          <FolderSize placed={placed} state={state} path={path} />
        </SizeLine>
        {folder.warnings.length === 0 ? null : (
          <ul className="story-warnings">
            {folder.warnings.map(({ kind, cards }) => (
              <Chip key={kind} kind={ChipKind.warning} isItem>
                {cardsWith(kind, cards)}
              </Chip>
            ))}
          </ul>
        )}
      </div>
      {uses.length === 0 ? null : (
        <ul aria-label={usesLabel(folder)}>
          {uses.map((row) => (
            <UseRow
              {...props}
              key={row.use.to.id}
              row={row}
              isLeftOut={marks['data-has-fact'] === false}
            />
          ))}
        </ul>
      )}
      <FolderCards {...props} />
    </div>
  );
};
