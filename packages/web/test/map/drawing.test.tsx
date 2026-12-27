import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cardLabel } from '../../src/map/card-label.js';
import { limitWords } from '../../src/code/limit-words.js';
import { panelActions } from '../../src/code/panel-actions.js';
import { fileLabel, titleLabel } from '../../src/map/boxes/group-text.js';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { movingMap, press, pressableLines, showMap, stopNamed, tool } from '../helpers/map-page.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { smallChange } from '../helpers/small-change.js';
import { usedByMany } from '../helpers/used-by-many.js';

vi.mock('../../src/map/card-label.js', { spy: true });
vi.mock('../../src/code/limit-words.js', { spy: true });
vi.mock('../../src/code/panel-actions.js', { spy: true });
vi.mock('../../src/map/boxes/group-text.js', { spy: true });

const drawn = vi.mocked(cardLabel);
const drawnFiles = vi.mocked(limitWords);
const drawnPanel = vi.mocked(panelActions);
const drawnBox = vi.mocked(titleLabel);
const drawnFile = vi.mocked(fileLabel);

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

describe('the boxes of files', () => {
  it('are not drawn again for a line under the mouse', () => {
    showMap(aroundAPick());
    press(tool('Group', 'Boxes of files'));

    const [line] = pressableLines();

    expect(drawnBox).toHaveBeenCalled();
    expect(drawnFile).toHaveBeenCalled();

    drawnBox.mockClear();
    drawnFile.mockClear();
    fireEvent.mouseEnter(line ?? document.body);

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
