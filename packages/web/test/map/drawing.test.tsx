import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cardLabel } from '../../src/map/card-label.js';
import { limitWords } from '../../src/code/limit-words.js';
import { press, showMap, stopNamed, tool } from '../helpers/map-page.js';
import { smallChange } from '../helpers/small-change.js';

vi.mock('../../src/map/card-label.js', { spy: true });
vi.mock('../../src/code/limit-words.js', { spy: true });

const drawn = vi.mocked(cardLabel);
const drawnFiles = vi.mocked(limitWords);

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
