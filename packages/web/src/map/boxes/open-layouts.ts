import { userCounts, type LinkedCards } from '../../model/card-links.js';
import type { FileGroup } from '../../model/file-groups.js';
import { CardMode, type Size } from '../card-text.js';
import {
  closedMaps,
  forBothCards,
  layoutOfGroups,
  namesIn,
  placeThings,
  type Arranged,
  type ClosedMap,
  type GroupLayout,
  type GroupedBoxes,
} from './group-layout.js';
import { ofBox } from './lane-grid.js';
import { once } from './once.js';
import { openedBox, smallestArea, type OpenedBox } from './opened-box.js';
import { startsOpen } from './starts-open.js';

/** Without a set of open boxes it is the map for the room that boxes are arranged for. */
export type OpenLayouts = (mode: CardMode, open?: ReadonlySet<FileGroup>) => GroupLayout;

export interface LayoutsOfChange extends OpenLayouts {
  /** All boxes when every card can be read at once in this room, or in the one for `OpenLayouts`; else none. */
  opensIn: (room?: Size) => ReadonlySet<FileGroup>;
}

type BoxesInside = readonly (() => (mode: CardMode) => OpenedBox)[];

interface KeptMap {
  asked: string;
  layout: GroupLayout;
}

const MOST_KEPT = 20;

interface AllOpened extends Size, Arranged {}

/** With columns and rows of its own, for a change that starts with it. */
function allOpened(
  { groups, links }: GroupedBoxes,
  inside: BoxesInside,
): (mode: CardMode) => AllOpened {
  return forBothCards((mode, kept) =>
    placeThings(
      { things: groups, links },
      (group) => [ofBox(inside, groups.indexOf(group))()(mode)],
      kept,
    ),
  );
}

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
 * place in it, or its side and its row when it has no line. A question that was among the last
 * `MOST_KEPT` brings the same object.
 */
export function openLayouts(grouped: GroupedBoxes, cards: readonly LinkedCards[]): LayoutsOfChange {
  const { groups } = grouped;
  const onTheMap = once(() => ({
    links: cards,
    nameOf: namesIn(groups),
    usersOf: userCounts(cards),
  }));
  const inside = groups.map((group) => once(() => openedBox(group, onTheMap())));
  const opened = allOpened(grouped, inside);
  const canBeRead = (sizeOfMap: () => Size, room?: Size): boolean =>
    startsOpen(
      groups.map((group, i) => ({
        areaOfFiles: smallestArea(group, onTheMap()),
        sizeOf: () => ofBox(inside, i)()(CardMode.compact),
      })),
      sizeOfMap,
      room,
    );
  const isSmall = once(() => canBeRead(() => opened(CardMode.compact)));
  const closed = once(() =>
    closedMaps({ ...grouped, nameOf: onTheMap().nameOf }, isSmall() ? opened : undefined),
  );
  /** The one asked for longest ago comes first. */
  let keptMaps: readonly KeptMap[] = [];

  const workOut = (mode: CardMode, isOpen: readonly boolean[]): GroupLayout => {
    const openedBoxes = inside.map((box, i) => (isOpen[i] === true ? box()(mode) : undefined));
    const map = closed()(mode);

    return isOpen.includes(true) ? withOpened(grouped, map, openedBoxes) : map.layout;
  };

  const layoutOf: OpenLayouts = (mode, open) => {
    const isOpen = groups.map((group) => open?.has(group) ?? isSmall());
    const asked = [mode, ...isOpen].join();
    const before = keptMaps.find((kept) => kept.asked === asked);
    const now = before ?? { asked, layout: workOut(mode, isOpen) };

    keptMaps = [...keptMaps.filter((kept) => kept !== before), now].slice(-MOST_KEPT);

    return now.layout;
  };

  return Object.assign(layoutOf, {
    opensIn: (room?: Size) => {
      const all = new Set(groups);
      const isOpen =
        room === undefined ? isSmall() : canBeRead(() => layoutOf(CardMode.compact, all), room);

      return isOpen ? all : new Set<FileGroup>();
    },
  });
}
