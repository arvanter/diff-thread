import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  FactKind,
  FileDiffStatus,
  MechanicalReason,
  UnresolvedReason,
  type ReviewPackage,
} from '@diffthread/core/types';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../src/app.js';
import { standInForResizeObserver } from './helpers/resize-observer.js';
import {
  REPO,
  fullStep,
  gap,
  hunkOf,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
  unchanged,
  useAt,
} from './helpers/review-package.js';

const PAYLOAD = '<img src=x onerror=alert(1)>"\' onfocus=x \u202e\u0007\u2028\u200b&lt;b&gt;';
const SHOWN =
  '<img src=x onerror=alert(1)>"\' onfocus=x \\u{202e}\\u{7}\\u{2028}\\u{200b}&lt;b&gt;';
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

const FIELDS = [
  'base ref',
  'head ref',
  'repo name',
  'tsconfig path',
  'piece name',
  'piece path',
  'removed name',
  'old path',
  'circle name',
  'circle path',
  'gap text',
  'gap path',
  'run warning',
  'unplaced name',
  'unplaced path',
  'test path',
  'set-aside path',
  'set-aside old path',
  'test old path',
  'unnamed path',
  'other story name',
  'name on the way',
  'path on the way',
] as const;

type Field = (typeof FIELDS)[number];

function hostile(field: Field): string {
  return `${field}: ${PAYLOAD}`;
}

function hostilePackage(): ReviewPackage {
  const piece = symbolAt(hostile('piece path'), hostile('piece name'));
  const gone = symbolAt('new.ts', hostile('removed name'));
  const between = symbolAt(hostile('circle path'), hostile('circle name'));
  const unplaced = symbolAt(hostile('unplaced path'), hostile('unplaced name'));
  const other = symbolAt('other.ts', hostile('other story name'));
  const onTheWay = symbolAt(hostile('path on the way'), hostile('name on the way'));
  const { metadata } = packageOf().walkthrough;
  const setAside = { repoId: REPO, status: FileDiffStatus.modified, hunks: [] };

  return packageOf(
    {
      repos: [{ id: hostile('repo name') }],
      stories: [
        story(
          modified(piece, hunkOf(piece.filePath, 1, 0)),
          {
            ...fullStep(
              { ...removed(gone, hunkOf('new.ts', 0, 1)), oldFilePath: hostile('old path') },
              1,
            ),
            via: [onTheWay],
          },
          sharedStep(other, 1),
        ),
        story(modified(other)),
      ],
      facts: [
        { kind: FactKind.callersNotUpdated, symbol: gone },
        {
          kind: FactKind.circularDependency,
          from: between,
          to: piece,
          path: [piece, between, piece],
        },
        { kind: FactKind.widelyUsed, symbol: piece, users: 3 },
      ],
      context: {
        symbols: [unchanged(between, 3), unchanged(onTheWay, 4)],
        edges: [],
        frontier: [],
      },
      edgeUses: [
        {
          edge: gap(piece, hostile('gap text'), UnresolvedReason.noSymbol),
          uses: [useAt(3, { filePath: hostile('gap path') })],
        },
      ],
      testChanges: [
        {
          attached: true,
          repoId: REPO,
          filePath: hostile('test path'),
          exercisesSymbol: piece,
        },
      ],
      mechanicalChanges: [
        {
          repoId: REPO,
          filePath: hostile('set-aside path'),
          oldFilePath: hostile('set-aside old path'),
          reason: MechanicalReason.renameOrMove,
        },
      ],
      unclassifiedChanges: [modified(unplaced)],
      metadata: {
        ...metadata,
        baseRef: hostile('base ref'),
        headRef: hostile('head ref'),
        project: hostile('tsconfig path'),
        warnings: [hostile('run warning')],
      },
    },
    {
      setAside: [
        {
          ...setAside,
          filePath: hostile('test path'),
          oldFilePath: hostile('test old path'),
        },
        {
          ...setAside,
          filePath: hostile('unnamed path'),
          hunks: [hunkOf(hostile('unnamed path'), 1, 0)],
        },
      ],
    },
  );
}

function textNodes(): Text[] {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];

  while (walker.nextNode() !== null) {
    nodes.push(walker.currentNode as Text);
  }

  return nodes;
}

function attributeValues(): string[] {
  return [...document.body.querySelectorAll('*')].flatMap((element) =>
    [...element.attributes].map(({ value }) => value),
  );
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  standInForResizeObserver();
});

afterEach(() => {
  cleanup();
});

/** Each section as it opens, and the map once more with all there is to say on its cards. */
async function* views(): AsyncGenerator<string> {
  for (const link of screen.getAllByRole('link', { name: /^(Overview|Map|Gaps|Set aside) ?/ })) {
    fireEvent.click(link);
    await screen.findByRole('link', { name: link.textContent, current: 'page' });
    yield link.textContent;
  }

  fireEvent.click(screen.getByRole('link', { name: 'Map' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Detailed' }));
  yield 'Map, detailed';
}

describe('hostile text on the page', () => {
  it('is shown as the characters it is, in every section', async () => {
    const shown = new Set<Field>();
    const reviewPackage = hostilePackage();

    render(<App host={{ loadPackage: async () => Promise.resolve(reviewPackage) }} />);
    await screen.findByRole('navigation');

    for await (const _view of views()) {
      const texts = textNodes().map(({ data }) => data);
      const page = [...texts, ...attributeValues()].join('\n');

      expect([...texts, ...attributeValues()].filter((text) => HIDDEN.test(text))).toEqual([]);
      expect(document.body.querySelectorAll('img, script, b[onfocus], [onerror]')).toHaveLength(0);
      expect(
        textNodes()
          .filter(({ data }) => data.includes('onerror'))
          .filter(({ parentElement }) => parentElement?.closest('bdi[dir="ltr"]') === null),
      ).toEqual([]);

      for (const field of FIELDS.filter((name) => page.includes(`${name}: ${SHOWN}`))) {
        shown.add(field);
      }
    }

    expect(FIELDS.filter((field) => !shown.has(field))).toEqual([]);
  });
});
