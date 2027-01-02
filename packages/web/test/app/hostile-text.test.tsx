import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  FactKind,
  FileDiffStatus,
  MechanicalReason,
  Side,
  UnresolvedReason,
  type ReviewPackage,
} from '@diffthread/core/types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/app/app.js';
import { OpenAnswer } from '../../src/host/review-host.js';
import { reviewOf } from '../../src/model/review.js';
import { goToFolders, goToStories, tool } from '../helpers/map-page.js';
import { hostOf } from '../helpers/host.js';
import { showOpenBoxes } from '../helpers/open-boxes-page.js';
import { markedFile } from '../helpers/marked-file.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { standInForResizeObserver } from '../helpers/resize-observer.js';
import {
  REPO,
  call,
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
} from '../helpers/review-package.js';

vi.mock('../../src/map/boxes/starts-open.js', () => ({ startsOpen: () => false }));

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
  'line of code',
  'owner of a line',
  'path of a use',
  'line of an unplaced change',
  'set-aside line',
  'path of a lost import',
  'lost import',
  'folder name',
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
  const other = symbolAt(`${hostile('folder name')}/other.ts`, hostile('other story name'));
  const onTheWay = symbolAt(hostile('path on the way'), hostile('name on the way'));
  const owner = symbolAt(piece.filePath, hostile('owner of a line'));
  const code = markedFile(piece.filePath, [`+${hostile('line of code')}`, '+']);
  const unplacedCode = markedFile(unplaced.filePath, [`+${hostile('line of an unplaced change')}`]);
  const setAsideCode = markedFile(hostile('unnamed path'), [`+${hostile('set-aside line')}`]);
  const { metadata } = packageOf().walkthrough;
  const setAside = { repoId: REPO, status: FileDiffStatus.modified, hunks: [] };

  return packageOf(
    {
      repos: [{ id: REPO }, { id: hostile('repo name') }],
      stories: [
        story(
          modified(piece, code.hunk(0, 0)),
          {
            ...fullStep(
              { ...removed(gone, hunkOf('new.ts', 0, 1)), oldFilePath: hostile('old path') },
              1,
            ),
            via: [onTheWay],
          },
          sharedStep(other, 1),
          fullStep(modified(owner, code.hunk(1, 1)), 1),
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
        {
          edge: call(piece, between),
          uses: [useAt(3, { filePath: hostile('path of a use') })],
        },
        { edge: call(piece, onTheWay), uses: [useAt(1)] },
        { edge: call(piece, other), uses: [useAt(1)] },
        { edge: call(other, piece), uses: [useAt(1)] },
        { edge: call(onTheWay, gone), uses: [useAt(1, { side: Side.base })] },
      ],
      testChanges: [
        {
          attached: true,
          repoId: REPO,
          filePath: hostile('test path'),
          exercisesSymbol: piece,
        },
      ],
      unresolvedTestImports: [
        {
          repoId: REPO,
          filePath: hostile('path of a lost import'),
          specifier: hostile('lost import'),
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
      unclassifiedChanges: [modified(unplaced, unplacedCode.hunk())],
      metadata: {
        ...metadata,
        baseRef: hostile('base ref'),
        headRef: hostile('head ref'),
        project: hostile('tsconfig path'),
        warnings: [hostile('run warning')],
      },
    },
    {
      sources: [code.source],
      setAside: [
        {
          ...setAside,
          filePath: hostile('test path'),
          oldFilePath: hostile('test old path'),
        },
        {
          ...setAside,
          filePath: hostile('unnamed path'),
          hunks: [setAsideCode.hunk()],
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

/** In one piece: what stands out in a line is an element of its own. */
function linesOfCode(): string[] {
  return [...document.body.querySelectorAll('.line-text')].map(({ textContent }) => textContent);
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  standInForResizeObserver();
});

afterEach(() => {
  cleanup();
});

function* viewsOfBoxes(): Generator<string> {
  fireEvent.click(tool('Cards', 'Detailed'));
  yield 'Boxes of files';

  for (const file of document.body.querySelectorAll(SHARED_PARTS.file)) {
    fireEvent.click(file);
    yield `Code of ${file.id}`;
  }

  for (const line of document.body.querySelectorAll('.pressable-line')) {
    fireEvent.click(line);
    yield 'A line between boxes';
  }
}

/** Each section as it opens, then the map with all there is to say on its cards, and all code. */
async function* views(): AsyncGenerator<string> {
  for (const link of screen.getAllByRole('link', { name: /^(Overview|Map|Gaps|Set aside) ?/ })) {
    fireEvent.click(link);
    await screen.findByRole('link', { name: link.textContent, current: 'page' });
    yield link.textContent;

    if (link.textContent !== 'Map') {
      for (const entry of screen.queryAllByRole('button', { expanded: false, hidden: true })) {
        fireEvent.click(entry);
      }

      yield `${link.textContent}, opened`;
    }
  }

  fireEvent.click(screen.getByRole('link', { name: 'Map' }));
  await screen.findByRole('application');
  yield* viewsOfBoxes();

  goToStories();
  yield 'Map, detailed';

  for (const card of document.body.querySelectorAll(SHARED_PARTS.card)) {
    fireEvent.click(card);

    for (const button of screen.queryAllByRole('button', { name: 'Whole file' })) {
      fireEvent.click(button);
    }

    yield `Code of ${card.id}`;

    for (const lines of document.body.querySelectorAll('.code-links li button[aria-label]')) {
      fireEvent.click(lines);
      yield `A link of ${card.id}`;
      fireEvent.click(card);
    }
  }

  for (const circle of document.body.querySelectorAll(SHARED_PARTS.circleButton)) {
    fireEvent.click(circle);
    yield 'A circle';
  }

  for (const line of document.body.querySelectorAll('.pressable-line')) {
    fireEvent.click(line);
    yield 'A line of the map';
  }

  fireEvent.click(screen.getByRole('button', { name: 'Reading order' }));
  yield 'Reading order';

  goToFolders();
  yield 'Map by folder';

  for (const row of document.body.querySelectorAll(SHARED_PARTS.folderLink)) {
    fireEvent.click(row);
    yield 'The links to another folder';
  }
}

describe('hostile text on the page', () => {
  it.each([
    { answer: OpenAnswer.opened, after: ' at line 1.' },
    { answer: OpenAnswer.openedOther, after: ' at line 1.' },
    { answer: OpenAnswer.openedWithoutLine, after: ', but DiffThread' },
  ])('is shown as the characters it is when the editor says $answer', async ({ answer, after }) => {
    const openInEditor = async (): Promise<OpenAnswer> => Promise.resolve(answer);

    render(<App host={hostOf(hostilePackage(), { openInEditor })} />);
    fireEvent.click(await screen.findByRole('link', { name: 'Map' }));
    await screen.findByRole('application');
    goToStories();
    fireEvent.click(document.body.querySelector(SHARED_PARTS.card) ?? document.body);

    const button = screen.getByRole('button', { name: /^Open in editor/ });

    fireEvent.click(button);
    await screen.findByText(/^Your editor was asked/);

    const words = document.body.querySelector('.editor-words');
    const path = `piece path: ${SHOWN}`;

    expect(button.getAttribute('aria-label')).toBe(`Open in editor: ${path}:1`);
    expect(words?.textContent).toContain(`Your editor was asked to open ${path}${after}`);
    expect(words?.querySelector('bdi[dir="ltr"]')?.textContent).toBe(path);
  });

  it('is shown as the characters it is in the names of the boxes of files', async () => {
    render(<App host={hostOf(hostilePackage())} />);
    fireEvent.click(await screen.findByRole('link', { name: 'Map' }));
    await screen.findByRole('application');

    const labelsOf = (part: string): string =>
      [...document.body.querySelectorAll(part)]
        .map((element) => element.getAttribute('aria-label'))
        .join('\n');

    expect(labelsOf(SHARED_PARTS.group)).toMatch(/^Group (piece name|owner of a line): /mu);
    expect(labelsOf(SHARED_PARTS.group)).toContain(`: ${SHOWN}, `);
    expect(labelsOf(SHARED_PARTS.file)).toContain(`piece path: ${SHOWN}`);
    expect(
      [...document.body.querySelectorAll(`${SHARED_PARTS.group} bdi[dir="ltr"]`)].some(
        ({ textContent }) => textContent.includes('<img src=x'),
      ),
    ).toBe(true);
  });

  it('is shown as the characters it is in the names of an opened file and its cards', () => {
    const review = reviewOf(hostilePackage());

    showOpenBoxes(review.groupedFiles.groups, review);

    const { cardInFile, fileTitle } = SHARED_PARTS;

    for (const [part, name] of [
      [cardInFile, 'piece name'],
      [fileTitle, 'piece path'],
    ] as const) {
      const buttons = [...document.body.querySelectorAll(part)];
      const labels = buttons.map((button) => button.getAttribute('aria-label') ?? '');

      expect(labels.some((label) => label.includes(`${name}: ${SHOWN}`))).toBe(true);
      expect(labels.filter((label) => HIDDEN.test(label))).toEqual([]);
      expect(buttons.some(({ textContent }) => /<img src=x|&lt;b&gt;/u.test(textContent))).toBe(
        true,
      );
      expect(buttons.filter((button) => /[\p{Cf}\p{Zl}\p{Zp}]/u.test(button.textContent))).toEqual(
        [],
      );
    }

    expect(document.body.querySelector('img')).toBeNull();
  });

  it('is shown as the characters it is in the names of the lines between boxes', async () => {
    render(<App host={hostOf(hostilePackage())} />);
    fireEvent.click(await screen.findByRole('link', { name: 'Map' }));
    await screen.findByRole('application');

    const { lineStops } = SHARED_PARTS;
    const labels = [...document.body.querySelectorAll(`${lineStops}, ${lineStops} > button`)].map(
      (element) => element.getAttribute('aria-label') ?? '',
    );

    expect(labels.some((label) => label.startsWith('Lines of '))).toBe(true);
    expect(labels.some((label) => label.includes(' and '))).toBe(true);
    expect(labels).toContain(`Lines of owner of a line: ${SHOWN}`);
    expect(labels.filter((label) => HIDDEN.test(label))).toEqual([]);
  });

  it('is shown as the characters it is in the list of the pieces of a file', async () => {
    render(<App host={hostOf(hostilePackage())} />);
    fireEvent.click(await screen.findByRole('link', { name: 'Map' }));
    await screen.findByRole('application');

    const file = [...document.body.querySelectorAll(SHARED_PARTS.file)].find((element) =>
      element.getAttribute('aria-label')?.includes('piece path'),
    );

    fireEvent.click(file ?? document.body);

    const list = screen.getByRole('group', { name: /pieces of code in/ });

    expect(list.textContent).toContain(SHOWN);
    expect(list.textContent).toContain('piece name');
    expect(list.textContent).not.toMatch(/[\p{Cf}\p{Zl}\p{Zp}]/u);
    expect(list.querySelector('img')).toBeNull();
  });

  it('is shown as the characters it is above a box or a file that is picked', async () => {
    render(<App host={hostOf(hostilePackage())} />);
    fireEvent.click(await screen.findByRole('link', { name: 'Map' }));
    await screen.findByRole('application');

    const { boxTitle, file } = SHARED_PARTS;

    const saidOf = (button: Element): string => {
      fireEvent.click(button);

      return document.getElementById('map-status')?.textContent ?? '';
    };

    const titles: string[] = [];
    const said = [...document.body.querySelectorAll(`${boxTitle}, ${file}`)]
      .map((button) => {
        const words = saidOf(button);

        titles.push(
          ...[...document.body.querySelectorAll(`${SHARED_PARTS.mapRow} [title]`)].map(
            (element) => element.getAttribute('title') ?? '',
          ),
        );

        return words;
      })
      .join('\n');

    expect(titles.some((title) => title.includes(SHOWN))).toBe(true);
    expect(titles.filter((title) => HIDDEN.test(title))).toEqual([]);

    expect(said).toContain('<img src=x onerror=alert(1)>');
    expect(said).not.toMatch(/[\p{Cf}\p{Zl}\p{Zp}]/u);
    expect(document.body.querySelector('img')).toBeNull();
  });

  it('is shown as the characters it is, in every section', async () => {
    const shown = new Set<Field>();
    const reviewPackage = hostilePackage();

    render(<App host={hostOf(reviewPackage)} />);
    await screen.findByRole('navigation');

    const seen: string[] = [];

    for await (const view of views()) {
      seen.push(view);

      const texts = textNodes().map(({ data }) => data);
      const page = [...texts, ...attributeValues(), ...linesOfCode()].join('\n');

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
    expect(
      ['Code of ', 'A link of ', 'A circle', 'A line of the map'].filter(
        (start) => !seen.some((view) => view.startsWith(start)),
      ),
    ).toEqual([]);
    expect(seen).toContain('The links to another folder');
    expect(seen).toContain('A line between boxes');
  });
});
