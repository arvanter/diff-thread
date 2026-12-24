import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  FactKind,
  MechanicalReason,
  UnresolvedReason,
  type ReviewPackage,
} from '@diffthread/core/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.js';
import { NoAnswerError } from '../src/review-host.js';
import { bigChange } from './helpers/big-change.js';
import { onScreen, press, stopNamed, stopNames, tool, viewNow } from './helpers/map-page.js';
import { standInForResizeObserver } from './helpers/resize-observer.js';
import {
  REPO,
  gap,
  modified,
  packageOf,
  story,
  symbolAt,
  useAt,
} from './helpers/review-package.js';

const pay = symbolAt('src/pay.ts', 'pay');

const PACKAGE = packageOf({
  stories: [story(modified(pay))],
  edgeUses: ['a(...)', 'b(...)'].map((text) => ({
    edge: gap(pay, text, UnresolvedReason.noSymbol),
    uses: [useAt(3)],
  })),
  mechanicalChanges: ['a.json', 'b.json', 'c.json'].map((filePath) => ({
    repoId: REPO,
    filePath,
    reason: MechanicalReason.config,
  })),
});

const SECTIONS = [
  { link: 'Map', hash: '#map', heading: 'Map of the change' },
  { link: 'Gaps (2)', hash: '#gaps', heading: 'What DiffThread couldn’t work out' },
  { link: 'Set aside (3)', hash: '#set-aside', heading: 'Set aside from the stories' },
  { link: 'Overview', hash: '#overview', heading: 'feat/order-refunds' },
];

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  standInForResizeObserver();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function heading(): HTMLElement {
  return screen.getByRole('heading', { level: 1 });
}

async function open(answer: Promise<ReviewPackage> = Promise.resolve(PACKAGE)): Promise<void> {
  render(<App host={{ loadPackage: async () => answer }} />);
  await waitFor(() => {
    expect(heading().textContent).not.toBe('Loading the change');
  });
}

async function openBroken(error: unknown): Promise<void> {
  const answer = Promise.reject(error instanceof Error ? error : new Error(String(error)));

  answer.catch(() => undefined);
  await open(answer);
}

describe('page: loading', () => {
  it('says it is loading until the package is there, then shows the overview', async () => {
    let answer!: (reviewPackage: ReviewPackage) => void;

    render(
      <App host={{ loadPackage: async () => new Promise((resolve) => (answer = resolve)) }} />,
    );

    const status = screen.getByRole('status');

    expect(heading().textContent).toBe('Loading the change');
    expect(screen.queryByRole('navigation')).toBeNull();

    await act(async () => {
      answer(PACKAGE);

      return Promise.resolve();
    });

    expect(heading().textContent).toBe('feat/order-refunds');
    expect(screen.getByRole('status')).toBe(status);
    expect(status.textContent).toBe('The change is loaded');
    expect(document.activeElement).toBe(document.body);
  });

  it('ignores an answer it no longer waits for', async () => {
    let answerLate!: (reviewPackage: ReviewPackage) => void;

    const late = new Promise<ReviewPackage>((resolve) => (answerLate = resolve));
    const { rerender } = render(<App host={{ loadPackage: async () => late }} />);

    rerender(<App host={{ loadPackage: async () => Promise.resolve(PACKAGE) }} />);
    await screen.findByRole('heading', { name: 'feat/order-refunds' });

    await act(async () => {
      answerLate({} as ReviewPackage);

      return Promise.resolve();
    });

    expect(heading().textContent).toBe('feat/order-refunds');
  });

  it('says the command has probably stopped when nothing answers', async () => {
    await openBroken(new NoAnswerError());

    expect(heading().textContent).toBe('DiffThread doesn’t answer');
    expect(screen.getByRole('main').textContent).toContain(
      'Run diffthread view again and open the address it prints.',
    );
    expect(screen.getByRole('status').textContent).toBe('DiffThread doesn’t answer');
  });

  it('gives the message to report for an answer it can’t show', async () => {
    await openBroken(new SyntaxError('Unexpected token \u202e<'));

    expect(heading().textContent).toBe('This change can’t be shown');
    expect(screen.getByRole('main').textContent).toContain('a bug in DiffThread');
    expect(screen.getByRole('main').textContent).toContain('Unexpected token \\u{202e}<');
    expect(screen.getByRole('status').textContent).toBe('This change can’t be shown');
  });

  it('says so too for a package without what the page needs, and for a mistake while drawing', async () => {
    const { walkthrough } = PACKAGE;
    const badRef = { ...walkthrough.metadata, headRef: 5 as unknown as string };

    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await open(Promise.resolve({} as ReviewPackage));
    expect(heading().textContent).toBe('This change can’t be shown');
    cleanup();

    await open(Promise.resolve({ ...PACKAGE, walkthrough: { ...walkthrough, metadata: badRef } }));
    expect(heading().textContent).toBe('This change can’t be shown');
    expect(screen.getByRole('status').textContent).toBe('This change can’t be shown');
  });
});

describe('page: sections', () => {
  it('has a link for each section, with the number of links not followed and of files set aside', async () => {
    await open();

    const links = within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('link');

    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Overview', '#overview'],
      ['Map', '#map'],
      ['Gaps (2)', '#gaps'],
      ['Set aside (3)', '#set-aside'],
    ]);
    expect(links.map((link) => link.getAttribute('aria-current'))).toEqual([
      'page',
      null,
      null,
      null,
    ]);
  });

  it('shows the section of a link, marks the link and moves the focus to the section’s heading', async () => {
    await open();

    for (const { link, hash, heading: title } of SECTIONS) {
      fireEvent.click(screen.getByRole('link', { name: link }));
      await waitFor(() => {
        expect(heading().textContent).toBe(title);
      });

      expect(window.location.hash).toBe(hash);
      expect(document.activeElement).toBe(heading());
      expect(
        screen.getAllByRole('link').filter((entry) => entry.hasAttribute('aria-current')),
      ).toEqual([screen.getByRole('link', { name: link })]);
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
      expect(screen.getAllByRole('main')).toHaveLength(1);
    }
  });

  it('moves the focus back to the heading when the open section is chosen again', async () => {
    await open();

    const link = screen.getByRole('link', { name: 'Overview' });

    link.focus();
    fireEvent.click(link);
    await waitFor(() => {
      expect(window.location.hash).toBe('#overview');
    });

    expect(document.activeElement).toBe(heading());
    expect(heading().textContent).toBe('feat/order-refunds');
  });

  it('opens at the section in the address, without moving the focus', async () => {
    window.history.replaceState(null, '', '/#gaps');
    await open();

    expect(heading().textContent).toBe('What DiffThread couldn’t work out');
    expect(document.activeElement).toBe(document.body);
  });

  it('shows the overview for an address it doesn’t know', async () => {
    window.history.replaceState(null, '', '/#nothing');
    await open();

    expect(heading().textContent).toBe('feat/order-refunds');
  });
});

describe('page: from the overview to the map, and back', () => {
  const { walkthrough, ...rest } = bigChange(3);

  const CHANGE = {
    ...rest,
    walkthrough: {
      ...walkthrough,
      facts: [
        ...walkthrough.stories.map(({ entryPoint }) => ({
          kind: FactKind.callersNotUpdated,
          symbol: entryPoint,
        })),
        ...walkthrough.facts,
      ],
    },
  };

  const FIRST_STOPS = [
    'Story 1: Story0Service.handle0',
    'Story 2: Story1Service.handle0',
    'Story 3: Story2Service.handle0',
  ];

  async function goToSection(link: string | HTMLElement, title: string): Promise<void> {
    press(typeof link === 'string' ? screen.getByRole('link', { name: link }) : link);
    await screen.findByRole('heading', { level: 1, name: title });
  }

  function linkToFact(title: string): HTMLElement {
    const summary = screen.getByText(title).closest('details');

    return within(summary ?? document.body).getByRole('link', {
      name: 'Show only these on the map',
      hidden: true,
    });
  }

  it('opens a story on the map and moves the focus to it, once', async () => {
    await open(Promise.resolve(CHANGE));
    await goToSection('Story 2 Story1Service.handle0', 'Map of the change');

    const title = stopNamed('Story 2: Story1Service.handle0');

    expect(document.activeElement).toBe(title);
    expect(title.getAttribute('aria-expanded')).toBe('true');
    expect(stopNames()).not.toEqual(FIRST_STOPS);
    expect(stopNames()).toEqual(expect.arrayContaining(FIRST_STOPS));

    fireEvent.keyDown(title, { key: 'ArrowDown' });
    fireEvent.keyDown(title, { key: '+' });

    const placeLeft = viewNow();
    const stopsLeft = stopNames();

    await goToSection('Overview', 'feat/order-refunds');
    await goToSection('Map', 'Map of the change');

    expect(document.activeElement).toBe(heading());
    expect(viewNow()).toEqual(placeLeft);
    expect(stopNames()).toEqual(stopsLeft);
  });

  it('shows a story it goes to from its title down, with the cards below it', async () => {
    await open(Promise.resolve(CHANGE));
    await goToSection('Story 3 Story2Service.handle0', 'Map of the change');

    expect(onScreen(stopNamed('Story 3: Story2Service.handle0')).slice(0, 2)).toEqual([24, 24]);
  });

  it('shows one kind of fact on the map, also when that kind was shown already', async () => {
    await open(Promise.resolve(CHANGE));

    for (let times = 0; times < 2; times += 1) {
      await goToSection(linkToFact('Callers not updated'), 'Map of the change');

      expect(document.activeElement).toBe(heading());
      expect(tool('Show only', /^Callers not updated/).getAttribute('aria-pressed')).toBe('true');
      expect(tool('Show only', /^Gap/).getAttribute('aria-pressed')).toBe('false');
      expect(stopNames()).toEqual(FIRST_STOPS);

      await goToSection('Overview', 'feat/order-refunds');
    }
  });

  it('keeps what was chosen on the map while the page is open', async () => {
    await open(Promise.resolve(CHANGE));
    await goToSection('Map', 'Map of the change');

    press(tool('Cards', 'Detailed'));
    press(tool('Links', /^Other links/));
    press(tool('Show only', /^Gap/));
    press(stopNamed('Story 3: Story2Service.handle0'));

    const stopsLeft = stopNames();

    await goToSection('Gaps (6)', 'What DiffThread couldn’t work out');
    await goToSection('Map', 'Map of the change');

    expect(stopNames()).toEqual(stopsLeft);
    expect(stopNames().length).toBeGreaterThan(FIRST_STOPS.length);
    expect(
      screen
        .getAllByRole('button', { pressed: true })
        .map((button) => button.textContent.replace(/ \(\d+\)/, '')),
    ).toEqual(['Detailed', 'Other links', 'Gap']);
  });

  it.each([{ altKey: true }, { ctrlKey: true }, { shiftKey: true }])(
    'opens the map as it is for a click that the browser has a use of its own for: %o',
    async (keys) => {
      await open(Promise.resolve(CHANGE));
      fireEvent.click(screen.getByRole('link', { name: 'Story 2 Story1Service.handle0' }), keys);
      await screen.findByRole('heading', { level: 1, name: 'Map of the change' });

      expect(stopNames()).toEqual(FIRST_STOPS);
    },
  );

  it('opens the map as it is for a click that asks for a new tab or window', async () => {
    await open(Promise.resolve(CHANGE));

    const link = screen.getByRole('link', { name: 'Story 2 Story1Service.handle0' });

    fireEvent.click(link, { metaKey: true });
    await screen.findByRole('heading', { level: 1, name: 'Map of the change' });

    expect(document.activeElement).toBe(heading());
    expect(stopNames()).toEqual(FIRST_STOPS);
  });
});
