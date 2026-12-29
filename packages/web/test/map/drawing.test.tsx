import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cardLabel } from '../../src/map/card-label.js';
import { limitWords } from '../../src/code/limit-words.js';
import { panelActions } from '../../src/code/panel-actions.js';
import { labelInBox } from '../../src/map/boxes/card-in-box.js';
import { openLayouts } from '../../src/map/boxes/open-layouts.js';
import { CardMode } from '../../src/map/card-text.js';
import { boxOfSpot } from '../../src/map/view.js';
import type { GroupSpot } from '../../src/model/file-groups.js';
import { fileLabel, titleLabel } from '../../src/map/boxes/group-text.js';
import { shapeOf } from '../../src/map/boxes/line-shape.js';
import { PickedKind } from '../../src/model/paths.js';
import { elementIdOf, pick } from '../../src/map/map-state.js';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { found } from '../helpers/found.js';
import {
  inPanel,
  movingMap,
  press,
  pressableLines,
  showMap,
  stopNamed,
  tabTo,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { openOnly, showOpenBoxes } from '../helpers/open-boxes-page.js';
import { REVIEW, SOURCES, boxOf, codeOf, nameOf } from '../helpers/opened-boxes.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { changeMap } from '../helpers/section-page.js';
import { smallChange } from '../helpers/small-change.js';
import { usedByMany } from '../helpers/used-by-many.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));
vi.mock('../../src/map/card-label.js', { spy: true });
vi.mock('../../src/code/limit-words.js', { spy: true });
vi.mock('../../src/code/panel-actions.js', { spy: true });
vi.mock('../../src/map/boxes/card-in-box.js', { spy: true });
vi.mock('../../src/map/boxes/group-text.js', { spy: true });
vi.mock('../../src/map/boxes/line-shape.js', { spy: true });

const FAR_AWAY = 40;
const EDGE_IN_SIGHT = 24;

const drawn = vi.mocked(cardLabel);
const drawnFiles = vi.mocked(limitWords);
const drawnPanel = vi.mocked(panelActions);
const drawnBox = vi.mocked(titleLabel);
const drawnFile = vi.mocked(fileLabel);
const drawnLine = vi.mocked(shapeOf);

afterEach(cleanup);

describe('the open code', () => {
  it('is not drawn again for what changes on the map alone', () => {
    showMap(smallChange());
    press(stopNamed(/^refund/));

    expect(drawnFiles).toHaveBeenCalled();

    drawnFiles.mockClear();
    press(tool('Cards', 'Detailed'));
    press(tool('Stories', 'Open all'));
    press(tool('Zoom', 'Zoom out'));

    expect(drawnFiles).not.toHaveBeenCalled();
  });

  it('is not drawn again for what changes on the map with lines behind boxes', () => {
    showMap(usedByMany());
    press(tool('Group', 'Boxes of files'));
    drawnPanel.mockClear();
    press(stopNamed(/^src\/settings\.ts, /));

    expect(drawnPanel).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /lines behind boxes$/ })).toBeDefined();

    drawnPanel.mockClear();
    press(tool('Cards', 'Detailed'));
    press(tool('Zoom', 'Zoom out'));
    press(tool('Cards', 'Compact'));

    expect(drawnPanel).not.toHaveBeenCalled();
  }, 30_000);
});

describe('the map with boxes of files', () => {
  it('draws only that line again for a line under the mouse, and no box', () => {
    showMap(aroundAPick());
    press(tool('Group', 'Boxes of files'));

    const [line] = pressableLines();

    expect(drawnBox).toHaveBeenCalled();
    expect(drawnFile).toHaveBeenCalled();

    drawnBox.mockClear();
    drawnFile.mockClear();
    drawnLine.mockClear();
    fireEvent.pointerEnter(line ?? document.body);

    expect(movingMap().querySelector(SHARED_PARTS.lineThatStandsOut)).not.toBeNull();
    expect(new Set(drawnLine.mock.calls.map(([{ points }]) => points)).size).toBe(1);
    expect(drawnBox).not.toHaveBeenCalled();
    expect(drawnFile).not.toHaveBeenCalled();
  });
});

describe('the map with lines behind boxes', () => {
  it('is not drawn again when their list opens or closes', () => {
    showMap(usedByMany());
    press(tool('Group', 'Boxes of files'));

    const button = screen.getByRole('button', { name: /lines behind boxes$/ });

    expect(drawnBox).toHaveBeenCalled();

    drawnBox.mockClear();
    press(button);

    expect(button.getAttribute('aria-pressed')).toBe('true');

    press(button);

    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(drawnBox).not.toHaveBeenCalled();
  }, 30_000);
});

describe('the other boxes of files', () => {
  it('are not drawn again when a line gets the focus', () => {
    showMap(aroundAPick());
    press(tool('Group', 'Boxes of files'));

    const [first, second] = movingMap().querySelectorAll<HTMLElement>(
      `${SHARED_PARTS.lineStops}:has(> :nth-child(2)) > button`,
    );

    tabTo(first ?? document.body);
    drawnBox.mockClear();
    drawnFile.mockClear();
    tabTo(second ?? document.body);

    expect(document.activeElement).toBe(second);
    expect(movingMap().querySelector(SHARED_PARTS.lineThatStandsOut)).not.toBeNull();
    expect(drawnBox).not.toHaveBeenCalled();
    expect(drawnFile).not.toHaveBeenCalled();
  });
});

describe('the cards of the map', () => {
  it('are not drawn again for what changes in the code panel alone', () => {
    showMap(smallChange());
    drawn.mockClear();
    press(stopNamed(/^refund/));

    expect(drawn).toHaveBeenCalled();

    const panel = within(screen.getByRole('region', { name: 'Code panel' }));

    drawn.mockClear();

    for (const name of ['Show the whole file', 'Side by side', 'One column']) {
      press(panel.getByRole('button', { name }));
    }

    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowLeft' });

    expect(drawn).not.toHaveBeenCalled();
  });
});

describe('a line between two files', () => {
  it('has the mouse without a card or a box that is drawn again', () => {
    showOpenBoxes([boxOf('abch')]);

    const inBox = found(pressableLines().find((line) => line.closest(SHARED_PARTS.group) !== null));

    for (const drawnPart of [drawnBox, drawnFile, vi.mocked(labelInBox)]) {
      drawnPart.mockClear();
    }

    fireEvent.pointerEnter(inBox);

    expect(movingMap().querySelector(SHARED_PARTS.lineThatStandsOut)).not.toBeNull();
    expect(drawnBox).not.toHaveBeenCalled();
    expect(drawnFile).not.toHaveBeenCalled();
    expect(labelInBox).not.toHaveBeenCalled();
  });
});

describe('the cards in an opened box', () => {
  const layoutWith = openLayouts(SOURCES.groupedFiles, REVIEW.linkedCards);
  const drawnCard = vi.mocked(labelInBox);
  const drawnCards = (): string[] => drawnCard.mock.calls.map(([{ card }]) => nameOf(card)).sort();

  const spotOfCard = (name: string): GroupSpot => {
    const card = found(REVIEW.cards.find((each) => nameOf(each) === name));

    return found(SOURCES.groupedFiles.spotOf(card.node.id));
  };

  const cardOnMap = (name: string): HTMLElement =>
    found(document.getElementById(elementIdOf(spotOfCard(name))) ?? undefined);

  const pickCard = (name: string): void => {
    changeMap((state) => pick(state, { kind: PickedKind.code, code: codeOf(name) }));
  };

  it('are drawn again with another pick only where their look changes', () => {
    showOpenBoxes([boxOf('abch')]);
    pickCard('h/one');
    drawnCard.mockClear();
    pickCard('c/other');

    expect(drawnCards()).toEqual(['c/other', 'h/one']);
  });

  it('are drawn again with the panel only where the stripe comes or goes', () => {
    showOpenBoxes([boxOf('abch')]);
    drawnLine.mockClear();
    pickCard('a/near');

    const inBox = found(
      layoutWith(CardMode.compact, new Set([boxOf('abch')])).groups.find(
        ({ group }) => group === boxOf('abch'),
      )?.lines,
    ).map(({ points }) => JSON.stringify(points));
    const linesDrawn = (): string[] =>
      drawnLine.mock.calls
        .map(([{ points }]) => JSON.stringify(points))
        .filter((points) => inBox.includes(points));

    expect(new Set(linesDrawn()).size).toBe(inBox.length);

    drawnCard.mockClear();
    press(cardOnMap('a/near'));

    expect(drawnCards()).toEqual(['a/near']);

    drawnCard.mockClear();
    drawnLine.mockClear();
    press(inPanel('Close'));

    expect(drawnCards()).toEqual(['a/near']);
    expect(linesDrawn()).toEqual([]);
  });

  it('come into sight with the focus at the place that they have by then', () => {
    showOpenBoxes([boxOf('dei')]);
    drawnCard.mockClear();
    openOnly(boxOf('dei'), boxOf('abch'));

    expect(drawnCards()).not.toContain('i/lone');

    fireEvent.keyDown(movingMap(), { key: '0' });

    for (let step = 0; step < FAR_AWAY; step += 1) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
      fireEvent.keyDown(movingMap(), { key: 'ArrowDown' });
    }

    tabTo(cardOnMap('i/lone'));

    const { x, y, zoom } = viewNow();
    const layout = layoutWith(CardMode.compact, new Set([boxOf('dei'), boxOf('abch')]));
    const spot = spotOfCard('i/lone');
    const card = found(boxOfSpot(layout, spot));
    const before = layoutWith(CardMode.compact, new Set([boxOf('dei')]));

    expect(boxOfSpot(before, spot)).not.toEqual(card);

    const [left, top] = [x + card.x * zoom, y + card.y * zoom];

    expect([left, top].map((edge) => Math.round(edge))).toEqual([EDGE_IN_SIGHT, EDGE_IN_SIGHT]);
  });
});
