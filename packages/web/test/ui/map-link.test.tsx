import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MapLink } from '../../src/ui/map-link.js';

afterEach(cleanup);

const link = (): HTMLElement => screen.getByRole('link', { name: 'Open the map' });

function showLink(isMain: boolean): () => number {
  let count = 0;

  render(
    <MapLink
      isMain={isMain}
      onOpen={() => {
        count += 1;
      }}
    >
      Open the map
    </MapLink>,
  );

  return () => count;
}

describe.each([
  ['the main link', true],
  ['a link in a text', false],
])('%s to the map', (_, isMain) => {
  it('leads to the map, and tells the page when it is pressed', () => {
    const count = showLink(isMain);

    expect(link().getAttribute('href')).toBe('#map');

    fireEvent.click(link());

    expect(count()).toBe(1);
  });

  it.each(['altKey', 'ctrlKey', 'metaKey', 'shiftKey'])(
    'tells the page nothing with the %s held down, which asks for a new tab or window',
    (key) => {
      const count = showLink(isMain);

      fireEvent.click(link(), { [key]: true });

      expect(count()).toBe(0);
    },
  );

  it('says whether it is the main one', () => {
    showLink(isMain);

    expect(link().dataset.isMain).toBe(isMain ? 'true' : undefined);
  });
});
