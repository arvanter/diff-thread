import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { aroundAPick } from '../helpers/around-a-pick.js';
import { hostOf } from '../helpers/host.js';
import { press, showMap, tool } from '../helpers/map-page.js';
import { goToSection, openMap, waitForMap } from '../helpers/map-of-app.js';
import { ReaderWish, readerWishes } from '../helpers/reader-wishes.js';

const NAME = 'Moving light';

const byGroup = (): HTMLElement => tool('Group', 'Boxes of files');
const lightButton = (): HTMLElement => screen.getByRole('button', { name: NAME });
const hasButton = (): boolean => screen.queryByRole('button', { name: NAME }) !== null;
const isOn = (): boolean => lightButton().getAttribute('aria-pressed') === 'true';

function showGroups(): void {
  showMap(aroundAPick());
  press(byGroup());
}

beforeEach(() => {
  readerWishes();
});

afterEach(cleanup);

describe('the button for the moving light', () => {
  it('is there on the map with boxes of files, and on at first', () => {
    showGroups();

    expect(isOn()).toBe(true);
  });

  it('is off after a press, and on again after another one', () => {
    showGroups();
    press(lightButton());

    expect(isOn()).toBe(false);

    press(lightButton());

    expect(isOn()).toBe(true);
  });

  it('stays off after a visit to the overview and to another map', async () => {
    await openMap(hostOf(aroundAPick()));
    press(byGroup());
    press(lightButton());
    await goToSection('Overview', 'feat/order-refunds');
    await goToSection('Map', 'Map of the change');
    await waitForMap();

    expect(isOn()).toBe(false);

    press(byGroup());
    press(byGroup());

    expect(isOn()).toBe(false);
  });

  it('is not there by story, nor by folder', () => {
    showMap(aroundAPick());

    expect(hasButton()).toBe(false);

    press(tool('Group', 'By folder'));

    expect(hasButton()).toBe(false);
  });

  it('comes after all other buttons of its row, so that it moves none of them', () => {
    showGroups();

    const names = screen.getAllByRole('button').map(({ textContent }) => textContent);

    expect(names.slice(0, names.indexOf(NAME) + 1)).toEqual([
      'Boxes of files',
      'By folder',
      'Compact',
      'Detailed',
      'Code panel',
      NAME,
    ]);
  });

  it.each(Object.values(ReaderWish))('is not there for a reader with %s', (wish) => {
    readerWishes(wish);
    showGroups();

    expect(hasButton()).toBe(false);
  });

  it('goes and comes back with that wish while the page is open, and is as it was', () => {
    showGroups();
    press(lightButton());

    for (const wish of Object.values(ReaderWish)) {
      readerWishes(wish);

      expect(hasButton()).toBe(false);

      readerWishes();

      expect(isOn()).toBe(false);
    }
  });
});
