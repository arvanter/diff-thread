import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cardLabel } from '../../src/map/card-label.js';
import { limitWords } from '../../src/code/limit-words.js';
import { panelActions } from '../../src/code/panel-actions.js';
import { fileLabel, titleLabel } from '../../src/map/boxes/group-text.js';
import { shapeOf } from '../../src/map/boxes/line-shape.js';
import { aroundAPick } from '../helpers/around-a-pick.js';
import {
  movingMap,
  press,
  pressableLines,
  showMap,
  stopNamed,
  tabTo,
  tool,
} from '../helpers/map-page.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { smallChange } from '../helpers/small-change.js';
import { usedByMany } from '../helpers/used-by-many.js';

vi.mock('../../src/map/card-label.js', { spy: true });
vi.mock('../../src/code/limit-words.js', { spy: true });
vi.mock('../../src/code/panel-actions.js', { spy: true });
vi.mock('../../src/map/boxes/group-text.js', { spy: true });
vi.mock('../../src/map/boxes/line-shape.js', { spy: true });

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
