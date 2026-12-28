import { FactKind } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import { FIRST_PANEL_STATE } from '../../src/code/panel-state.js';
import { circleOpener, panelActions } from '../../src/code/panel-actions.js';
import type { PageMemory } from '../../src/app/page-memory.js';
import {
  Arrival,
  MapKind,
  closeAll,
  closeFolders,
  comeBack,
  elementIdOf,
  firstMapState,
  follow,
  goTo,
  leaveGroups,
  showFact,
  shownLevel,
  shownMap,
  titleSpot,
  toggleFact,
  toggleFolder,
  toggleFolders,
  toggleGroups,
  spotsFrom,
  type FileSpot,
  type MapState,
} from '../../src/map/map-state.js';
import { cardLinks } from '../../src/model/card-links.js';
import { fileGroups, type FileGroup, type GroupFile } from '../../src/model/file-groups.js';
import { PickedKind } from '../../src/model/paths.js';
import { reviewOf } from '../../src/model/review.js';
import { found } from '../helpers/found.js';
import { linksBetween } from '../helpers/linked.js';
import { mapByFolderChange } from '../helpers/map-by-folder-change.js';
import {
  fullStep,
  modified,
  packageOf,
  sharedStep,
  story,
  symbolIn,
} from '../helpers/review-package.js';

/** `src/a/one` and `src/a/two` use each other; `src/b/alone` has no link. */
const REVIEW = reviewOf(
  packageOf({
    stories: [
      story(
        modified(symbolIn('src/a/one')),
        fullStep(modified(symbolIn('src/a/two')), 1),
        fullStep(modified(symbolIn('src/b/alone')), 1),
      ),
      story(modified(symbolIn('src/b/other')), sharedStep(symbolIn('src/a/two'), 0)),
    ],
    edgeUses: linksBetween(symbolIn)(
      'src/a/one > src/a/two',
      'src/a/two > src/a/one',
      'src/b/other > src/a/two',
    ),
  }),
);

const { groups, spotOf } = REVIEW.groupedFiles;

function groupAt(index: number): FileGroup {
  const group = groups[index];

  if (group === undefined) {
    throw new Error(`There is no group ${String(index)}.`);
  }

  return group;
}

function fileAt(group: FileGroup, index: number): GroupFile {
  const file = group.files[index];

  if (file === undefined) {
    throw new Error(`There is no file ${String(index)}.`);
  }

  return file;
}

const BY_STORY = firstMapState(REVIEW);
const BY_FOLDER = toggleFolders(BY_STORY, REVIEW);
const BY_GROUP = toggleGroups(BY_STORY);
const CARD = { story: 1, card: '1-1' };

describe('the map with boxes of files', () => {
  it('is one of three, of which one is shown', () => {
    expect([BY_STORY, BY_FOLDER, BY_GROUP].map(shownMap)).toEqual([
      MapKind.story,
      MapKind.folder,
      MapKind.group,
    ]);
    expect(shownLevel(BY_GROUP)).toBeUndefined();
  });

  it('takes the place of the map by folder, and the other way round', () => {
    const fromFolders = toggleGroups(BY_FOLDER);
    const back = toggleFolders(fromFolders, REVIEW);

    expect(shownMap(fromFolders)).toBe(MapKind.group);
    expect(shownLevel(fromFolders)).toBeUndefined();
    expect(back).toEqual(BY_FOLDER);
    expect(shownMap(toggleGroups(back))).toBe(MapKind.group);
  });

  it('goes back by story when it is turned off, also after a while by folder', () => {
    expect(toggleGroups(BY_GROUP)).toEqual(BY_STORY);
    expect(shownMap(toggleGroups(toggleGroups(BY_FOLDER)))).toBe(MapKind.story);
  });

  it('leaves the open stories and folders as they were', () => {
    const [folder] = REVIEW.folderLevels[0]?.folders ?? [];

    if (folder === undefined) {
      throw new Error('There is no folder.');
    }

    const left = toggleFolder(closeAll(BY_FOLDER), folder);
    const away = toggleGroups(left);

    expect(away.byFolder).toBe(left.byFolder);
    expect(away.openStories).toBe(left.openStories);
    expect(toggleFolders(away, REVIEW)).toEqual(left);
  });
});

describe('going to a spot on the map with boxes of files', () => {
  const closed = toggleGroups(closeAll(closeFolders(BY_FOLDER)));

  it('leads to the file of a card, and opens no story and no folder', () => {
    const target = { target: CARD, arrival: Arrival.visit };

    expect(goTo(closed, CARD)).toEqual({ ...closed, ...target });
    expect(follow(closed, CARD)).toEqual({ ...closed, ...target, arrival: Arrival.follow });
    expect(comeBack(closed, CARD)).toEqual({ ...closed, ...target, arrival: Arrival.comeBack });
    expect(spotOf(CARD.card)?.file.path).toBe('src/a/two.ts');
  });

  it('leads to a story by story, and opens it', () => {
    const state = goTo(closed, { story: 2 });

    expect(shownMap(state)).toBe(MapKind.story);
    expect(state.openStories).toEqual(new Set([2]));
    expect(state.byFolder).toBe(closed.byFolder);
  });

  it('leads to a kind of warning by story, but not from the folders', () => {
    const picked = { shownFact: FactKind.gap };

    expect(showFact(BY_GROUP, FactKind.gap)).toEqual({ ...BY_STORY, ...picked });
    expect(toggleFact(BY_GROUP, FactKind.gap)).toEqual({ ...BY_STORY, ...picked });
    expect(showFact(BY_FOLDER, FactKind.gap)).toEqual({ ...BY_FOLDER, ...picked });
  });

  it('is left for the map by story, and no other map is', () => {
    expect(leaveGroups(BY_GROUP)).toEqual(BY_STORY);
    expect(leaveGroups(BY_FOLDER)).toBe(BY_FOLDER);
    expect(leaveGroups(BY_STORY)).toBe(BY_STORY);
  });
});

describe('a circle that is followed', () => {
  const [one, two] = groupAt(0).cards.map(({ node }) => node.code);

  if (one === undefined || two === undefined) {
    throw new Error('There is no circle.');
  }

  const circle = [one, two, one];

  /** The state of the map after what `act` does with it. */
  function stateAfter(state: MapState, act: (memory: MemoryOfTest) => void): MapState {
    let after = state;
    let panel = FIRST_PANEL_STATE;

    act({
      get panel() {
        return panel;
      },
      change: (update) => {
        after = typeof update === 'function' ? update(after) : update;
      },
      changePanel: (update) => {
        panel = typeof update === 'function' ? update(panel) : update;
      },
    });

    return after;
  }

  type MemoryOfTest = Pick<PageMemory, 'panel' | 'change' | 'changePanel'>;

  const fromOverview = (state: MapState): MapState =>
    stateAfter(state, (memory) => {
      circleOpener(REVIEW, memory)(one, circle);
    });

  it('leads by story from the overview, and opens the story of its card', () => {
    const state = fromOverview(toggleGroups(closeAll(BY_STORY)));

    expect(shownMap(state)).toBe(MapKind.story);
    expect(state.picked).toEqual({ kind: PickedKind.circle, circle });
    expect(state.openStories).toEqual(new Set([1]));
  });

  it('stays with the folders from the overview', () => {
    expect(shownMap(fromOverview(BY_FOLDER))).toBe(MapKind.folder);
  });

  it('leaves the boxes of files where they are from the panel', () => {
    const state = stateAfter(BY_GROUP, (memory) => {
      panelActions(REVIEW, memory).open(REVIEW.stories[0]?.pieces[0] ?? failed());
      panelActions(REVIEW, memory).followCircle(circle);
    });

    expect(shownMap(state)).toBe(MapKind.group);
    expect(state.picked).toEqual({ kind: PickedKind.circle, circle });
  });
});

function failed(): never {
  throw new Error('There is no piece.');
}

describe('the id of an element with boxes of files', () => {
  it('has numbers for a box and for a file in it, and never a path', () => {
    const [first, last] = [groupAt(0), groupAt(groups.length - 1)];

    expect(elementIdOf({ group: first })).toBe('map-group-0');
    expect(elementIdOf({ group: first, file: fileAt(first, 1) })).toBe('map-group-0-1');
    expect(elementIdOf({ group: last })).toBe('map-group-2');
    expect(elementIdOf({ group: last, file: fileAt(last, 0) })).toBe('map-group-2-0');
  });

  it('has a number more for a card in that file', () => {
    const [group] = groups;
    const spot = found(spotOf(CARD.card));

    expect(group?.files[1]).toBe(spot.file);
    expect(elementIdOf(spot)).toBe('map-group-0-1-0');
  });

  it('is another for each box, file and card of a big change', () => {
    const { codes, connections } = mapByFolderChange();
    const spots = fileGroups(codes, cardLinks(codes, connections)).flatMap((group): FileSpot[] => [
      { group },
      ...group.files.flatMap((file) => [
        { group, file },
        ...file.cards.map((card) => ({ group, file, card })),
      ]),
    ]);

    expect(spots.length).toBeGreaterThan(codes.length);
    expect(new Set(spots.map(elementIdOf)).size).toBe(spots.length);
  });

  it('leads from a card to its file, and from there to the title of its box', () => {
    const spot = found(spotOf(CARD.card));
    const { group, file } = spot;

    expect(spotsFrom(spot)).toEqual([spot, { group, file }, { group }]);
    expect(spotsFrom({ group, file })).toEqual([{ group, file }, { group }]);
    expect(spotsFrom({ story: 1, card: '1-0' })).toEqual([{ story: 1, card: '1-0' }, { story: 1 }]);
  });

  it('leads from a file to the title of its box', () => {
    const group = groupAt(0);

    expect(titleSpot({ group, file: fileAt(group, 1) })).toEqual({ group });
    expect(titleSpot({ group })).toEqual({ group });
  });
});
