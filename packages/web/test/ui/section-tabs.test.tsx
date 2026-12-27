import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Section } from '../../src/app/section.js';
import { SectionTabs } from '../../src/ui/section-tabs.js';

const TEXTS = {
  [Section.overview]: 'Overview',
  [Section.map]: 'Map',
  [Section.gaps]: 'Gaps (2)',
  [Section.setAside]: 'Set aside (3)',
};

afterEach(cleanup);

function showTabs(open: Section): () => number {
  let count = 0;

  render(
    <SectionTabs
      texts={TEXTS}
      open={open}
      onReopen={() => {
        count += 1;
      }}
    />,
  );

  return () => count;
}

function tabs(): HTMLElement[] {
  return within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('link');
}

describe('section tabs', () => {
  it('are links in a navigation with a name, in the order of the sections, each with its address', () => {
    showTabs(Section.overview);

    expect(tabs().map((tab) => [tab.textContent, tab.getAttribute('href')])).toEqual([
      ['Overview', '#overview'],
      ['Map', '#map'],
      ['Gaps (2)', '#gaps'],
      ['Set aside (3)', '#set-aside'],
    ]);
  });

  it.each(Object.values(Section))('say that only %s is the open one', (open) => {
    showTabs(open);

    expect(
      tabs()
        .filter((tab) => tab.hasAttribute('aria-current'))
        .map((tab) => [tab.textContent, tab.getAttribute('aria-current')]),
    ).toEqual([[TEXTS[open], 'page']]);
  });

  it('tell the page when the open one is pressed again, and not when another one is', () => {
    const count = showTabs(Section.map);

    fireEvent.click(screen.getByRole('link', { name: 'Overview' }));
    fireEvent.click(screen.getByRole('link', { name: 'Gaps (2)' }));
    expect(count()).toBe(0);

    fireEvent.click(screen.getByRole('link', { name: 'Map' }));
    expect(count()).toBe(1);
  });
});
