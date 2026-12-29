import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startsOpen } from '../../src/map/boxes/starts-open.js';
import { hostOf } from '../helpers/host.js';
import { inPanel, movingMap, press, showMap, tool, viewNow } from '../helpers/map-page.js';
import { goToSection, openMap } from '../helpers/map-of-app.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { smallChange } from '../helpers/small-change.js';

vi.mock('../../src/map/boxes/starts-open.js', { spy: true });

const { cardInFile, openedFile, file } = SHARED_PARTS;

const all = (selector: string): HTMLElement[] => [
  ...movingMap().querySelectorAll<HTMLElement>(selector),
];
const buttons = (sign: 'Open' | 'Close'): HTMLElement[] =>
  screen
    .queryAllByRole('button', { name: new RegExp(`^${sign} `, 'u') })
    .filter((button) => movingMap().contains(button));

const pickedCards = (): (string | null)[] =>
  all(`${cardInFile}[data-is-picked="true"]`).map((card) => card.getAttribute('aria-label'));

const byFile = (): HTMLElement => tool('Group', 'Boxes of files');

beforeEach(() => {
  vi.mocked(startsOpen).mockClear();
});

afterEach(cleanup);

describe('a small change on the map with boxes of files', () => {
  it('shows every card at once', () => {
    showMap(smallChange());
    press(byFile());

    expect(all(cardInFile).length).toBeGreaterThan(3);
    expect(all(file)).toEqual([]);
    expect(buttons('Open')).toEqual([]);
    expect(buttons('Close').length).toBeGreaterThan(0);
  });

  it('does so when “Detailed” was chosen before the map was first shown', () => {
    showMap(smallChange());
    press(tool('Cards', 'Detailed'));
    press(byFile());

    expect(all(file)).toEqual([]);
    expect(all(cardInFile).length).toBeGreaterThan(3);
  });

  it('is asked about when that map is first shown, and never again', async () => {
    await openMap(hostOf(smallChange()));
    press(tool('Group', 'By folder'));

    expect(startsOpen).not.toHaveBeenCalled();

    press(byFile());
    press(tool('Cards', 'Detailed'));
    await goToSection('Overview', 'feat/order-refunds');
    await goToSection('Map', 'Map of the change');

    expect(all(openedFile).length).toBeGreaterThan(0);
    expect(startsOpen).toHaveBeenCalledTimes(1);
  });

  it('keeps a box closed that was closed, with the pick and the place of the map', async () => {
    await openMap(hostOf(smallChange()));
    press(byFile());

    const [first] = buttons('Close');
    const before = buttons('Close').length;

    press(first ?? document.body);

    expect(buttons('Close')).toHaveLength(before - 1);

    press(tool('Cards', 'Detailed'));
    press(all(cardInFile)[0] ?? document.body);
    press(inPanel('Close'));
    fireEvent.keyDown(movingMap(), { key: '-' });
    fireEvent.keyDown(movingMap(), { key: 'ArrowLeft' });

    const [view, picked] = [viewNow(), pickedCards()];

    expect(picked).toHaveLength(1);
    await goToSection('Overview', 'feat/order-refunds');
    await goToSection('Map', 'Map of the change');

    expect(buttons('Open')).toHaveLength(1);
    expect(buttons('Close')).toHaveLength(before - 1);
    expect(viewNow()).toEqual(view);
    expect(pickedCards()).toEqual(picked);
  });
});
