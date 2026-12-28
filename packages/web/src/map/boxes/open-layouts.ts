import { userCounts, type LinkedCards } from '../../model/card-links.js';
import type { FileGroup } from '../../model/file-groups.js';
import type { CardMode } from '../card-text.js';
import {
  closedMaps,
  layoutOfGroups,
  namesIn,
  placeThings,
  type ClosedMap,
  type GroupLayout,
  type GroupedBoxes,
} from './group-layout.js';
import { ofBox } from './lane-grid.js';
import { once } from './once.js';
import { openedBox, type OpenedBox } from './opened-box.js';

/** Without a set of open boxes it is the map that the change starts with. */
export type OpenLayouts = (mode: CardMode, open?: ReadonlySet<FileGroup>) => GroupLayout;

const NONE_OPEN: ReadonlySet<FileGroup> = new Set();

/** The closed map with these boxes opened, by the numbers of their groups. */
function withOpened(
  { groups, links }: GroupedBoxes,
  { layout: closed, ...kept }: ClosedMap,
  opened: readonly (OpenedBox | undefined)[],
): GroupLayout {
  const boxes = closed.groups.map((box, i) => ({ ...box, ...opened[i] }));
  const placed = placeThings(
    { things: groups, links },
    (group) => boxes.filter((box) => box.group === group),
    kept,
  );

  return layoutOfGroups(
    placed,
    links,
    boxes.map((box, i) => {
      const { x, y } = ofBox(placed.boxes, i);

      return { ...box, x, y };
    }),
  );
}

/**
 * The map for any set of open boxes. All others keep their shape, and each box its column and its
 * place in it, or its side and its row when it has no line. The same question as the last one with
 * these cards brings the same object.
 */
export function openLayouts(grouped: GroupedBoxes, cards: readonly LinkedCards[]): OpenLayouts {
  const { groups } = grouped;
  const onTheMap = once(() => ({
    links: cards,
    nameOf: namesIn(groups),
    usersOf: userCounts(cards),
  }));
  const closed = once(() => closedMaps({ ...grouped, nameOf: onTheMap().nameOf }));
  const inside = groups.map((group) => once(() => openedBox(group, onTheMap())));
  const last = new Map<CardMode, { asked: string; layout: GroupLayout }>();

  return (mode, open = NONE_OPEN) => {
    const isOpen = groups.map((group) => open.has(group));
    const asked = isOpen.join();
    const before = last.get(mode);

    if (before?.asked === asked) {
      return before.layout;
    }

    const opened = inside.map((box, i) => (isOpen[i] === true ? box()(mode) : undefined));
    const map = closed()(mode);
    const layout = isOpen.includes(true) ? withOpened(grouped, map, opened) : map.layout;

    last.set(mode, { asked, layout });

    return layout;
  };
}
