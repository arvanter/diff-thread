import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  FactKind,
  FileDiffStatus,
  MechanicalReason,
  UnresolvedReason,
  type ReviewPackage,
} from '@diffthread/core/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/app/app.js';
import { NoAnswerError } from '../../src/host/review-host.js';
import { MapKind, STATUS_ID } from '../../src/map/map-state.js';
import { bigChange } from '../helpers/big-change.js';
import { hostWith } from '../helpers/host.js';
import { goToSection, waitForMap } from '../helpers/map-of-app.js';
import {
  goToStories,
  mapNow,
  nextInPanel,
  onScreen,
  press,
  stopNamed,
  stopNames,
  stops,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { partNamed, textOf } from '../helpers/page-text.js';
import { standInForResizeObserver } from '../helpers/resize-observer.js';
import {
  REPO,
  gap,
  hunkOf,
  modified,
  packageOf,
  story,
  symbolAt,
  useAt,
} from '../helpers/review-package.js';
import { heads } from '../helpers/shown-code.js';
import { smallChange } from '../helpers/small-change.js';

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
  render(<App host={hostWith(async () => answer)} />);
  await waitFor(() => {
    expect(heading().textContent).not.toBe('Loading the change');
  });
}

async function openBroken(error: unknown): Promise<void> {
  const answer = Promise.reject(error instanceof Error ? error : new Error(String(error)));

  answer.catch(() => undefined);
  await open(answer);
}

/** As if the reviewer opened it: nobody can press what is in a closed part. */
function openPart(title: string | RegExp): HTMLElement {
  const part = partNamed(title);

  part.setAttribute('open', '');

  return part;
}

describe('page: loading', () => {
  it('says it is loading until the package is there, then shows the overview', async () => {
    let answer!: (reviewPackage: ReviewPackage) => void;

    render(<App host={hostWith(async () => new Promise((resolve) => (answer = resolve)))} />);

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
    const { rerender } = render(<App host={hostWith(async () => late)} />);

    rerender(<App host={hostWith(async () => Promise.resolve(PACKAGE))} />);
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
    goToStories();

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

  it('keeps the theme that was chosen on the map in each section, until the page is loaded again', async () => {
    await open(Promise.resolve(CHANGE));

    await goToSection('Map', 'Map of the change');
    press(tool('Theme', 'Dark'));
    await goToSection('Gaps (6)', 'What DiffThread couldn’t work out');

    expect(document.documentElement.dataset.theme).toBe('dark');

    await goToSection('Map', 'Map of the change');

    expect(tool('Theme', 'Dark').getAttribute('aria-pressed')).toBe('true');

    cleanup();
    await open(Promise.resolve(CHANGE));
    await waitForMap();

    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(tool('Theme', 'System').getAttribute('aria-pressed')).toBe('true');
  });

  describe('with code open', () => {
    const inPanel = (name: string): HTMLElement =>
      within(screen.getByRole('region', { name: 'Code panel' })).getByRole('button', { name });

    const grip = (): HTMLElement => screen.getByRole('separator');

    async function openInFull(): Promise<void> {
      await open(Promise.resolve(CHANGE));
      await goToSection('Story 2 Story1Service.handle0', 'Map of the change');
      press(stopNamed(/^Story1Service.handle0/));
      fireEvent.keyDown(grip(), { key: 'End' });
      press(inPanel('Full screen'));
    }

    it('comes back to it as it was, also in full screen, after a visit to another section', async () => {
      await openInFull();
      press(nextInPanel());
      press(nextInPanel());
      press(nextInPanel());
      await goToSection('Gaps (6)', 'What DiffThread couldn’t work out');
      press(screen.getByRole('link', { name: 'Gaps (6)' }));
      await goToSection('Map', 'Map of the change');

      expect(screen.queryByRole('application')).toBeNull();
      expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(
        'Story1Service.loadEverythingThatStep1Needs',
      );
      expect(document.activeElement).toBe(heading());

      press(inPanel('Back to the map'));

      expect(grip().getAttribute('aria-valuenow')).toBe('75');
      expect(
        stopNamed(/^Story1Service.loadEverythingThatStep1Needs/).getAttribute('aria-current'),
      ).toBe('true');
    });

    it('shows the map for each link that leads to it, and beside it the code', async () => {
      await openInFull();
      press(screen.getByRole('link', { name: 'Map' }));

      expect(screen.queryByRole('application')).not.toBeNull();

      for (const link of [
        (): string => 'Open the map',
        (): string => 'Story 2 Story1Service.handle0',
        (): HTMLElement => linkToFact('Callers not updated'),
      ]) {
        press(inPanel('Full screen'));
        await goToSection('Overview', 'feat/order-refunds');
        await goToSection(link(), 'Map of the change');

        expect(screen.queryByRole('application')).not.toBeNull();
      }
    });
  });

  it.each([{ altKey: true }, { ctrlKey: true }, { shiftKey: true }])(
    'opens the map as it is for a click that the browser has a use of its own for: %o',
    async (keys) => {
      await open(Promise.resolve(CHANGE));
      fireEvent.click(screen.getByRole('link', { name: 'Story 2 Story1Service.handle0' }), keys);
      await screen.findByRole('heading', { level: 1, name: 'Map of the change' });

      expect(mapNow()).toBe(MapKind.group);

      goToStories();

      expect(stopNames()).toEqual(FIRST_STOPS);
    },
  );

  it('opens the map as it is for a click that asks for a new tab or window', async () => {
    await open(Promise.resolve(CHANGE));

    const link = screen.getByRole('link', { name: 'Story 2 Story1Service.handle0' });

    fireEvent.click(link, { metaKey: true });
    await screen.findByRole('heading', { level: 1, name: 'Map of the change' });

    expect(document.activeElement).toBe(heading());
    expect(mapNow()).toBe(MapKind.group);

    goToStories();

    expect(stopNames()).toEqual(FIRST_STOPS);
  });
});

describe('page: from a warning or a gap to its code', () => {
  const MAP = 'Map of the change';
  const GAPS = 'What DiffThread couldn’t work out';

  const panel = (): HTMLElement => screen.getByRole('region', { name: 'Code panel' });
  const title = (): HTMLElement => within(panel()).getByRole('heading', { level: 2 });

  const linkIn = (part: string, name: string): HTMLElement =>
    within(openPart(part)).getByRole('link', { name });

  const markedCards = (): HTMLElement[] =>
    stops().filter((stop) => stop.getAttribute('aria-current') === 'true');

  const found = [
    { fact: 'Callers not updated 1', name: 'pay', card: /^pay, Callers/ },
    { fact: 'Circular dependency 1', name: 'tick', card: /^tick, Circular/ },
    { fact: 'Circular dependency 1', name: 'now', card: /^now, unchanged/ },
    { fact: 'Gap 1', name: 'pay', card: /^pay, Callers/ },
    { fact: 'Widely used 1', name: 'log', card: /^log(,|$)/ },
  ];

  it.each(found)(
    'opens the code beside the map, with the focus on its name: $fact, $name',
    async ({ fact, name, card }) => {
      await open(Promise.resolve(smallChange()));
      await goToSection(linkIn(fact, name), MAP);

      expect(textOf(title())).toBe(name);
      expect(document.activeElement).toBe(title());
      expect(mapNow()).toBe(MapKind.group);
      expect(document.getElementById(STATUS_ID)?.textContent).toMatch(
        new RegExp(`^${name}: `, 'u'),
      );

      goToStories();

      expect(markedCards()).toEqual([stopNamed(card)]);
    },
  );

  it('opens a circle beside the map, with the focus on its title', async () => {
    await open(Promise.resolve(smallChange()));
    await goToSection(
      within(openPart('Circular dependency 1')).getByRole('button', {
        name: 'Follow this circle on the map',
      }),
      MAP,
    );

    expect(textOf(title())).toBe('Circular dependency');
    expect(document.activeElement).toBe(title());
    expect(screen.getAllByRole('status').map(textOf).join(' ')).toContain(
      'Circular dependency tick → now → tick:',
    );
  });

  it('opens the story of the code, and brings its card into view', async () => {
    const { walkthrough, ...rest } = bigChange(15);
    const [, , , entryPoint] = walkthrough.stories.map((entry) => entry.entryPoint);
    const symbol = entryPoint ?? pay;

    await open(
      Promise.resolve({
        ...rest,
        walkthrough: { ...walkthrough, facts: [{ kind: FactKind.callersNotUpdated, symbol }] },
      }),
    );
    await goToSection('Map', MAP);
    goToStories();

    const storyOfCode = (): HTMLElement => stopNamed(/^Story 4: /u);

    expect(storyOfCode().getAttribute('aria-expanded')).toBe('false');

    await goToSection('Overview', 'feat/order-refunds');
    await goToSection(linkIn('Callers not updated 1', symbol.qualifiedName), MAP);

    expect(mapNow()).toBe(MapKind.story);
    expect(storyOfCode().getAttribute('aria-expanded')).toBe('true');

    const [card, ...others] = markedCards();
    const [left = NaN, top = NaN, right = NaN, bottom = NaN] =
      card === undefined ? [] : onScreen(card);

    expect(others).toEqual([]);
    expect(Math.min(left, top)).toBeGreaterThanOrEqual(0);
    expect(Math.max(right, bottom)).toBeLessThanOrEqual(500);
  });

  it('opens a gap at its line, with the focus on its label', async () => {
    await open(Promise.resolve(smallChange()));
    await goToSection('Gaps (1)', GAPS);
    await goToSection('pay', MAP);

    const { activeElement } = document;

    expect(textOf(title())).toBe('pay');
    expect(panel().contains(activeElement)).toBe(true);
    expect(activeElement?.textContent).toMatch(/^Gap: gateway\.send\(\.\.\.\)\. Passed in/);
    expect(activeElement?.previousElementSibling?.textContent).toContain('return gateway.send(');
  });

  it('opens a gap at the first of its lines when it has several', async () => {
    const { walkthrough, ...rest } = smallChange();
    const edgeUses = walkthrough.edgeUses.map((entry) =>
      entry.edge.resolved ? entry : { ...entry, uses: [useAt(3), ...entry.uses] },
    );

    await open(Promise.resolve({ ...rest, walkthrough: { ...walkthrough, edgeUses } }));
    await goToSection('Gaps (1)', GAPS);
    await goToSection('pay', MAP);

    const { activeElement } = document;

    expect(activeElement?.textContent).toMatch(/^Gap: gateway\.send/);
    expect(activeElement?.previousElementSibling?.textContent).toContain('log(amount)');
  });

  it('opens a gap at the name of its code when its line is not in the package', async () => {
    await open();
    await goToSection('Gaps (2)', GAPS);
    press(screen.getAllByRole('link', { name: 'pay' })[1] ?? document.body);
    await screen.findByRole('heading', { level: 1, name: MAP });

    expect(textOf(title())).toBe('pay');
    expect(document.activeElement).toBe(title());
  });

  it('is left with Escape in full screen too, right after another section', async () => {
    await open(Promise.resolve(smallChange()));
    await goToSection('Map', MAP);
    goToStories();
    press(stopNamed(/^pay, Callers/));
    press(within(panel()).getByRole('button', { name: 'Full screen' }));
    await goToSection('Gaps (1)', GAPS);
    await goToSection('Map', MAP);

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });

    expect(markedCards()).toEqual([stopNamed(/^pay, Callers/)]);
  });

  it('shows the map again after full screen, and has no way back to code from before', async () => {
    const inPanel = (name: string): HTMLElement => within(panel()).getByRole('button', { name });

    await open(Promise.resolve(smallChange()));
    await goToSection('Map', MAP);
    goToStories();
    press(stopNamed(/^refund/));
    press(inPanel('pay'));
    press(inPanel('Full screen'));

    expect(inPanel('Back to refund')).toBeDefined();

    await goToSection('Overview', 'feat/order-refunds');
    await goToSection(linkIn('Widely used 1', 'log'), MAP);

    expect(screen.queryByRole('application')).not.toBeNull();
    expect(textOf(title())).toBe('log');
    expect(within(panel()).queryByRole('button', { name: /^Back to/ })).toBeNull();
  });
});

describe('page: the code of set-aside files', () => {
  it('is in as many columns as was picked, also after a visit to another section', async () => {
    const filePath = 'package.json';
    const setAside = [
      {
        repoId: REPO,
        filePath,
        status: FileDiffStatus.modified,
        hunks: [hunkOf(filePath, 1, 1)],
      },
    ];
    const reason = MechanicalReason.config;
    const mechanicalChanges = [{ repoId: REPO, filePath, reason }];

    const openFile = (): void => {
      press(within(openPart('Configuration 1')).getByRole('button', { name: filePath }));
    };

    await open(Promise.resolve(packageOf({ mechanicalChanges }, { setAside })));
    await goToSection('Set aside (1)', 'Set aside from the stories');
    openFile();
    press(screen.getByRole('button', { name: 'Side by side' }));
    await goToSection('Overview', 'feat/order-refunds');
    await goToSection('Set aside (1)', 'Set aside from the stories');
    openFile();

    expect(heads()).toHaveLength(6);
  });
});
