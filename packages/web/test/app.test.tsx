import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MechanicalReason, UnresolvedReason, type ReviewPackage } from '@diffthread/core/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/app.js';
import { NoAnswerError } from '../src/review-host.js';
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
  { link: 'Gaps (2)', hash: '#gaps', heading: 'What DiffThread couldn’t work out' },
  { link: 'Set aside (3)', hash: '#set-aside', heading: 'Set aside from the stories' },
  { link: 'Overview', hash: '#overview', heading: 'feat/order-refunds' },
];

beforeEach(() => {
  window.history.replaceState(null, '', '/');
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
      ['Gaps (2)', '#gaps'],
      ['Set aside (3)', '#set-aside'],
    ]);
    expect(links.map((link) => link.getAttribute('aria-current'))).toEqual(['page', null, null]);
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
