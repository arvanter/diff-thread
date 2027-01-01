import { describe, expect, it } from 'vitest';
import {
  Arrival,
  clearPicked,
  closeAll,
  closeFolders,
  comeBack,
  elementIdOf,
  firstMapState,
  follow,
  goTo,
  isUsePicked,
  keepInSight,
  leaveGroups,
  openFolders,
  showLevel,
  shownFacts,
  shownLevel,
  toggleFolder,
  toggleFolders,
  toggleOthers,
  toggleUse,
  type MapState,
} from '../../src/map/map-state.js';
import type { Folder, FolderLevel } from '../../src/model/folders.js';
import { PickedKind } from '../../src/model/paths.js';
import { reviewOf, type Review } from '../../src/model/review.js';
import { linksBetween } from '../helpers/linked.js';
import {
  fullStep,
  modified,
  packageOf,
  story,
  symbolIn,
  unchanged,
} from '../helpers/review-package.js';

/** `src/lib/log` is unchanged code that both stories pass; the levels are `a`, `b`, `lib` and the same with `src/a/deep`. */
function reviewWith(pieceCount: number): Review {
  const more = Array.from({ length: pieceCount - 4 }, (_, index) =>
    fullStep(modified(symbolIn(`src/b/more${String(index)}`)), 1),
  );
  const past = (path: string) => ({
    ...fullStep(modified(symbolIn(path)), 1),
    via: [symbolIn('src/lib/log')],
  });

  return reviewOf(
    packageOf({
      stories: [
        story(modified(symbolIn('src/a/one')), past('src/b/two'), ...more),
        story(modified(symbolIn('src/a/deep/three')), past('src/b/four')),
      ],
      context: { symbols: [unchanged(symbolIn('src/lib/log'), 3)], edges: [], frontier: [] },
      edgeUses: linksBetween(symbolIn)(
        'src/a/one > src/lib/log',
        'src/lib/log > src/b/two',
        'src/a/deep/three > src/lib/log',
        'src/lib/log > src/b/four',
      ),
    }),
  );
}

const REVIEW = reviewWith(5);

function levelAt(index: number, { folderLevels }: Review = REVIEW): FolderLevel {
  const level = folderLevels[index];

  if (level === undefined) {
    throw new Error(`There is no level ${String(index)}.`);
  }

  return level;
}

function folderAt(path: string, level = levelAt(0)): Folder {
  const folder = level.folders.find((found) => found.path === path);

  if (folder === undefined) {
    throw new Error(`There is no folder ${path}.`);
  }

  return folder;
}

const openPaths = ({ byFolder }: MapState, level = levelAt(0)): string[] =>
  level.folders.filter((folder) => byFolder?.open.has(folder) === true).map(({ path }) => path);

const BY_STORY = leaveGroups(firstMapState(REVIEW));
const BY_FOLDER = toggleFolders(BY_STORY, REVIEW);

describe('the map by folder', () => {
  it('is not there at first', () => {
    expect(BY_STORY.byFolder).toBeUndefined();
    expect(shownLevel(BY_STORY)).toBeUndefined();
  });

  it('starts at the highest level', () => {
    expect(REVIEW.folderLevels).toHaveLength(2);
    expect(shownLevel(BY_FOLDER)).toBe(levelAt(0));
  });

  it('has every folder of every level open up to 20 changed pieces, and none above', () => {
    const [few, many] = [20, 21].map((count) => {
      const review = reviewWith(count);
      const state = toggleFolders(firstMapState(review), review);

      return review.folderLevels.map((level) => openPaths(state, level).length);
    });

    expect(few).toEqual([3, 4]);
    expect(many).toEqual([0, 0]);
  });

  it('is as it was after a while by story, and so is the map by story', () => {
    const left = toggleFolder(showLevel(BY_FOLDER, levelAt(1)), folderAt('src/b', levelAt(1)));
    const byStory = toggleFolders(left, REVIEW);

    expect(shownLevel(byStory)).toBeUndefined();
    expect(byStory.openStories).toEqual(BY_STORY.openStories);
    expect(toggleFolders(closeAll(byStory), REVIEW)).toEqual({
      ...left,
      openStories: new Set(),
    });
  });

  it('leaves nothing behind by story but the folders as they were', () => {
    expect(toggleFolders(BY_FOLDER, REVIEW)).toEqual({
      ...BY_STORY,
      byFolder: BY_FOLDER.byFolder,
    });
  });

  it('leaves the open stories, the kind of cards and the other links as they are by story', () => {
    const { openStories, mode, areOthersShown } = toggleOthers(BY_FOLDER);

    expect({ openStories, mode, areOthersShown }).toEqual({ ...BY_STORY, areOthersShown: true });
  });

  it('has facts of its own, as unchanged code has one card here', () => {
    expect(shownFacts(REVIEW, BY_STORY)).toBe(REVIEW.mapFacts);
    expect(shownFacts(REVIEW, BY_FOLDER)).toBe(levelAt(0).mapFacts);
  });
});

describe('folders that open and close', () => {
  it('do so one by one', () => {
    const closed = toggleFolder(BY_FOLDER, folderAt('src/b'));

    expect(openPaths(closed)).toEqual(['src/a', 'src/lib']);
    expect(openPaths(toggleFolder(closed, folderAt('src/b')))).toEqual([
      'src/a',
      'src/b',
      'src/lib',
    ]);
  });

  it('do so all at once, at the shown level only', () => {
    const closed = closeFolders(BY_FOLDER);
    const opened = openFolders(showLevel(closeFolders(showLevel(closed, levelAt(1))), levelAt(0)));

    expect(openPaths(closed)).toEqual([]);
    expect(openPaths(closed, levelAt(1))).toHaveLength(4);
    expect(openPaths(opened)).toEqual(['src/a', 'src/b', 'src/lib']);
    expect(openPaths(opened, levelAt(1))).toEqual([]);
  });

  it('stay open at the other levels when all are opened at one', () => {
    expect(openPaths(openFolders(BY_FOLDER), levelAt(1))).toHaveLength(4);
  });

  it('leave the stories as they are', () => {
    expect(closeFolders(BY_FOLDER).openStories).toBe(BY_STORY.openStories);
  });
});

describe('going to a spot on the map by folder', () => {
  const CLOSED = closeAll(closeFolders(BY_FOLDER));

  it('opens the folder of a card, also of unchanged code from its second story, and no story', () => {
    const state = goTo(CLOSED, { story: 2, card: '2-1' });

    expect(openPaths(state)).toEqual(['src/lib']);
    expect(state.openStories).toEqual(new Set());
    expect(state).toMatchObject({
      target: { story: 2, card: '2-1' },
      arrival: Arrival.visit,
    });
    expect(openPaths(follow(CLOSED, { story: 1, card: '1-0' }))).toEqual(['src/a']);
  });

  it('changes no box when that of the card is open already, so that nothing is placed again', () => {
    const card = { story: 1, card: '1-0' };

    expect(follow(BY_FOLDER, card).byFolder).toBe(BY_FOLDER.byFolder);
    expect(follow(BY_STORY, card).openStories).toBe(BY_STORY.openStories);
  });

  it('goes back to the map by story for a story, and opens it', () => {
    const state = goTo(CLOSED, { story: 2 });

    expect(shownLevel(state)).toBeUndefined();
    expect(state.openStories).toEqual(new Set([2]));
    expect(openPaths(state)).toEqual([]);
  });

  it('opens no folder while the map is by story', () => {
    const state = goTo(toggleFolders(CLOSED, REVIEW), { story: 1, card: '1-0' });

    expect(state.openStories).toEqual(new Set([1]));
    expect(openPaths(state)).toEqual([]);
  });

  it('leaves a closed box closed when it only has to be in sight, or gets the focus back', () => {
    const card = { story: 1, card: '1-0' };

    expect(keepInSight(CLOSED, card)).toEqual({
      ...CLOSED,
      target: card,
      arrival: Arrival.follow,
    });
    expect(openPaths(comeBack(CLOSED, card))).toEqual([]);
    expect(keepInSight(CLOSED, undefined)).toBe(CLOSED);
  });

  it('knows each title by the number of its folder, and never by a path', () => {
    expect(elementIdOf({ folder: folderAt('src/b') })).toBe('map-folder-1');
    expect(elementIdOf({ folder: folderAt('src/b'), card: '1-2' })).toBe('map-1-2');
  });
});

describe('following the links from one folder to another', () => {
  const [use] = folderAt('src/a').uses;
  const [other] = folderAt('src/lib').uses;

  if (use === undefined || other === undefined) {
    throw new Error('A folder uses no other.');
  }

  it('holds the links and both paths, until it is pressed again', () => {
    const state = toggleUse(BY_FOLDER, use);

    expect(state.picked).toEqual({
      kind: PickedKind.folders,
      from: 'src/a',
      to: 'src/lib',
      links: use.links,
    });
    expect(use.links).toHaveLength(2);
    expect([isUsePicked(state, use), isUsePicked(state, other)]).toEqual([true, false]);
    expect(toggleUse(state, use)).toEqual(BY_FOLDER);
    expect(isUsePicked(toggleUse(state, other), other)).toBe(true);
  });

  it('is pressed at another level in the row with the same links, and in no other', () => {
    const [same] = folderAt('src/lib', levelAt(1)).uses;
    const [fewer] = folderAt('src/a', levelAt(1)).uses;

    if (same === undefined || fewer === undefined) {
      throw new Error('A folder uses no other.');
    }

    const state = showLevel(toggleUse(BY_FOLDER, other), levelAt(1));

    expect(isUsePicked(state, same)).toBe(true);
    expect(toggleUse(state, same).picked).toBeUndefined();
    expect(isUsePicked(showLevel(toggleUse(BY_FOLDER, use), levelAt(1)), fewer)).toBe(false);
    expect(isUsePicked(toggleUse(BY_FOLDER, fewer), use)).toBe(false);
  });

  it('goes on at another level and by story, and can be let go there', () => {
    const state = toggleUse(BY_FOLDER, use);

    expect(showLevel(state, levelAt(1)).picked).toBe(state.picked);
    expect(toggleFolders(state, REVIEW).picked).toBe(state.picked);
    expect(clearPicked(toggleFolders(state, REVIEW)).picked).toBeUndefined();
  });
});
