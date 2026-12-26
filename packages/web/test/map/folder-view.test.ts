import { describe, expect, it } from 'vitest';
import { folderLayoutOf, type FolderLayout } from '../../src/map/folder-layout.js';
import { boxInFocus, boxOfSpot, boxToShow, placeAfter, type MapPlace } from '../../src/map/view.js';
import type { Folder } from '../../src/model/folders.js';
import { reviewOf } from '../../src/model/review.js';
import { linksBetween } from '../helpers/linked.js';
import { modified, packageOf, story, symbolIn } from '../helpers/review-package.js';

const WINDOW = { width: 1048, height: 648 };
const PLACE: MapPlace = { x: 24, y: 24, zoom: 1 };

const [level] = reviewOf(
  packageOf({
    stories: ['src/a/x', 'src/a/y', 'src/b/z', 'src/c/w'].map((path) =>
      story(modified(symbolIn(path))),
    ),
    edgeUses: linksBetween(symbolIn)('src/a/x > src/b/z', 'src/a/x > src/c/w'),
  }),
).folderLevels;

const [a, b, c] = level?.folders ?? [];

if (level === undefined || a === undefined || b === undefined || c === undefined) {
  throw new Error('There are not three folders.');
}

function layoutWith(...open: readonly Folder[]): FolderLayout {
  return folderLayoutOf(
    [a, b, c].filter((folder) => folder !== undefined),
    {
      isOpen: (folder) => open.includes(folder),
      ofCard: () => ({ width: 400, height: 40 }),
    },
  );
}

const OPEN = layoutWith(a, b, c);
const CLOSED = layoutWith();

const [boxOfA, boxOfB] = OPEN.folders;

describe('a spot on the map by folder', () => {
  it('is a card in its box, or the title when the folder is closed or has no such card', () => {
    const card = boxOfB?.cards[0];

    expect(boxOfSpot(OPEN, { folder: b, card: '3-0' })).toEqual({
      x: (boxOfB?.x ?? 0) + (card?.x ?? 0),
      y: (boxOfB?.y ?? 0) + (card?.y ?? 0),
      width: 400,
      height: 40,
    });
    expect(boxOfSpot(CLOSED, { folder: b, card: '3-0' })).toEqual(boxOfSpot(CLOSED, { folder: b }));
  });

  it('has the room above the links to other folders for its title', () => {
    expect(boxOfSpot(OPEN, { folder: a })).toEqual({ x: 0, y: 0, width: 340, height: 54 });
  });

  it('is shown as a whole folder, or as a card', () => {
    expect(boxToShow(OPEN, { folder: a })).toBe(boxOfA);
    expect(boxToShow(OPEN, { folder: a, card: '1-0' })).toMatchObject({ width: 400 });
  });

  it('is all of a closed folder, or the title of an open one, when it has the focus', () => {
    expect(boxInFocus(CLOSED, { folder: a, card: '1-0' })).toBe(CLOSED.folders[0]);
    expect(boxInFocus(OPEN, { folder: a })).toMatchObject({ height: 54 });
  });

  it('is nowhere when its folder is of another level', () => {
    const { folders } = folderLayoutOf([a], { isOpen: () => true, ofCard: () => WINDOW });

    expect(folders).toHaveLength(1);
    expect(boxOfSpot({ ...OPEN, folders }, { folder: b })).toBeUndefined();
  });
});

describe('the place of the map when folders open or close', () => {
  it('leaves the folder that was pressed where it is', () => {
    const place = { ...PLACE, y: -200 };
    const spot = { folder: c };
    const after = placeAfter(
      { place, window: WINDOW, before: OPEN, after: layoutWith(b, c) },
      spot,
    );

    const onScreen = (layout: FolderLayout, { x, y }: MapPlace): number[] => {
      const box = boxOfSpot(layout, spot);

      return [x + (box?.x ?? NaN), y + (box?.y ?? NaN)];
    };

    expect(onScreen(layoutWith(b, c), after)).toEqual(onScreen(OPEN, place));
    expect(onScreen(layoutWith(b, c), place)).not.toEqual(onScreen(OPEN, place));
  });

  it('leaves the card in the middle where it is when nothing was pressed', () => {
    const wide = folderLayoutOf([a, b, c], {
      isOpen: () => true,
      ofCard: () => ({ width: 300, height: 400 }),
    });
    const window = { width: 500, height: 300 };
    const place = { x: 24, y: -260, zoom: 1 };
    const after = placeAfter({ place, window, before: OPEN, after: wide }, undefined);
    const card = { folder: c, card: '4-0' };

    expect(after.y + (boxOfSpot(wide, card)?.y ?? 0)).toBe(
      place.y + (boxOfSpot(OPEN, card)?.y ?? 0),
    );
  });
});
