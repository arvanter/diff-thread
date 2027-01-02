import { render, screen, waitFor } from '@testing-library/react';
import { App } from '../../src/app/app.js';
import type { ReviewHost } from '../../src/host/review-host.js';
import { press, stops } from './map-page.js';
import { standInForResizeObserver } from './resize-observer.js';

export async function waitForMap(): Promise<void> {
  await waitFor(() => {
    if (stops().length === 0) {
      throw new Error('The map has no card yet.');
    }
  });
}

export async function goToSection(link: string | HTMLElement, title: string): Promise<void> {
  press(typeof link === 'string' ? screen.getByRole('link', { name: link }) : link);
  await screen.findByRole('heading', { level: 1, name: title });
}

function openPage(host: ReviewHost, address: string): void {
  window.history.replaceState(null, '', address);
  standInForResizeObserver();
  render(<App host={host} />);
}

/** Opens the whole page at the map, and waits until the map is drawn. */
export async function openMap(host: ReviewHost): Promise<void> {
  openPage(host, '/#map');

  await waitForMap();
}

/** Opens the whole page at the map by story, as the overview does for a story. */
export async function openStory(host: ReviewHost, story: RegExp): Promise<void> {
  openPage(host, '/');
  press(await screen.findByRole('link', { name: story }));

  await waitForMap();
}
