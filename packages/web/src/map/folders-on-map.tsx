import type { JSX } from 'react';
import type { Folder, FolderSpot, FolderUse } from '../model/folders.js';
import { BoxesOnMap, type OnMapProps } from './both-maps.js';
import type { Size } from './card-text.js';
import type { MapByFolder } from './drawn-map.js';
import { FolderBox } from './folder-box.js';
import type { UseLine } from './folder-layout.js';
import { toggleFolder, toggleUse } from './map-state.js';
import { PathBehind, PathOnTop } from './path-lines.js';
import type { PathOnFolders } from './path-on-folders.js';

import { LineKind, Lines, PressableLine } from './story-lines.js';
import { useShowFocused, useSteadyMap, useTarget } from './use-map-moves.js';
import { boxInFocus } from './view.js';

interface UseLinesProps extends Pick<MapByFolder['layout'], 'width' | 'height' | 'lines'> {
  onToggleUse: (use: FolderUse) => void;
}

const keyOf = ({ use: { from, to } }: UseLine): string => `${from.id} ${to.id}`;

/** Under the boxes. */
const UseLines = ({ lines, width, height, onToggleUse }: UseLinesProps): JSX.Element => (
  <svg aria-hidden="true" className="story-lines" width={width} height={height}>
    <Lines
      kind={LineKind.read}
      links={lines.map(({ use, line, head }) => ({ line, head, isOldUse: use.isOldUse }))}
    />
    {lines.map((placed) => (
      <PressableLine
        key={keyOf(placed)}
        line={placed.line}
        onPress={() => {
          onToggleUse(placed.use);
        }}
      />
    ))}
  </svg>
);

interface PathBetweenCardsProps extends Pick<OnMapProps, 'onOpenLine'> {
  path: PathOnFolders;
  size: Size;
}

const PathBetweenCards = ({ path, size, onOpenLine }: PathBetweenCardsProps): JSX.Element => (
  <PathOnTop lines={path.lines.filter((line) => !path.behind.has(line))} size={size}>
    {path.cardLinks.map((link) => (
      <PressableLine
        key={`${link.from.id} ${link.to.id}`}
        line={link.line}
        onPress={() => {
          onOpenLine(link, link.story);
        }}
      />
    ))}
  </PathOnTop>
);

interface FoldersOnMapProps extends OnMapProps {
  map: MapByFolder;
}

export const FoldersOnMap = ({
  state,
  change,
  placesRef,
  map: { level, layout, path },
  openedCard,
  onOpenLine,
  ...props
}: FoldersOnMapProps): JSX.Element => {
  const keptRef = useSteadyMap<FolderSpot>(layout, placesRef, { key: level });
  const { onBlur, showFocused } = useShowFocused(state);

  useTarget(layout, { state, change }, ({ card }) => level.spotOf(card));

  const onToggle = (folder: Folder): void => {
    keptRef.current = { folder };
    change((before) => toggleFolder(before, folder));
  };

  const onToggleUse = (use: FolderUse): void => {
    change((before) => toggleUse(before, use));
  };

  return (
    <BoxesOnMap picked={state.picked} onBlur={onBlur}>
      <UseLines {...layout} onToggleUse={onToggleUse} />
      {path === undefined ? null : <PathBehind lines={[...path.behind]} size={layout} />}
      {layout.folders.map((placed) => (
        <FolderBox
          key={placed.folder.id}
          placed={placed}
          state={state}
          path={path}
          openedCard={level.spotOf(openedCard?.card)?.card}
          onToggle={onToggle}
          onToggleUse={onToggleUse}
          onFocus={(spot, element) => {
            showFocused(element, boxInFocus(layout, spot));
          }}
          onFocusUse={(row, element) => {
            showFocused(element, { ...row, x: placed.x + row.x, y: placed.y + row.y });
          }}
          {...props}
        />
      ))}
      {path === undefined ? null : (
        <PathBetweenCards path={path} size={layout} onOpenLine={onOpenLine} />
      )}
    </BoxesOnMap>
  );
};
