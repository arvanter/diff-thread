import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FileButton } from '../../../src/map/boxes/file-button.js';
import { CardMode } from '../../../src/map/card-text.js';
import { fileGroups, type GroupFile } from '../../../src/model/file-groups.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { FrameState, PLAIN, type FrameLook } from '../../../src/ui/frame.js';
import { HIDDEN_TEXT } from '../../helpers/hidden-text.js';
import { madeUpChange } from '../../helpers/made-up-change.js';
import { SHARED_PARTS } from '../../helpers/parts.js';

afterEach(cleanup);

const NOTHING = (): void => undefined;
const PLACE = { x: 12, y: 46, width: 180, height: 28 };
const PATH = 'packages/web/src/model/folders.ts';

function fileWith(cards: number, about: Partial<GroupFile> = {}): GroupFile {
  const names = Array.from({ length: cards }, (_, i) => `any/card${String(i)}`);
  const [file] = fileGroups(madeUpChange(names).codes, []).flatMap(({ files }) => files);

  if (file === undefined) {
    throw new Error('A file needs a card');
  }

  return { ...file, path: PATH, lines: { added: 31, removed: 4 }, ...about };
}

type FileProps = Partial<Omit<ComponentProps<typeof FileButton>, 'file'>>;

/** The map gives each file its id. */
const fileIdOf = ({ path }: GroupFile): string => `id-of-${path}`;

function renderFile(file: GroupFile, props: FileProps = {}): HTMLElement {
  render(
    <FileButton
      id={fileIdOf(file)}
      file={{ file, name: 'model/folders.ts', ...PLACE }}
      mode={CardMode.compact}
      isOpen={false}
      onPress={NOTHING}
      onFocus={NOTHING}
      {...props}
    />,
  );

  return screen.getByRole('button');
}

const { compact, detailed } = CardMode;
const REMOVED = { isRemoved: true, lines: { added: 0, removed: 40 } };
const UNCHANGED = { isUnchanged: true, lines: { added: 0, removed: 0 } };

describe('what a file in a box shows', () => {
  it.each([
    { what: 'compact', mode: compact, cards: 22, warnings: 0, shown: 'model/folders.ts22' },
    {
      what: 'compact, with a warning',
      mode: compact,
      cards: 22,
      warnings: 3,
      shown: 'model/folders.ts22',
    },
    {
      what: 'detailed',
      mode: detailed,
      cards: 22,
      warnings: 0,
      shown: 'model/folders.ts22 cards+31 −4',
    },
    {
      what: 'detailed, with warnings',
      mode: detailed,
      cards: 22,
      warnings: 3,
      shown: 'model/folders.ts22 cards+31 −43',
    },
    {
      what: 'detailed, of one card',
      mode: detailed,
      cards: 1,
      warnings: 1,
      shown: 'model/folders.ts1 card+31 −41',
    },
  ])('is its short name and its numbers: $what', ({ mode, cards, warnings, shown }) => {
    const file = renderFile(fileWith(cards, { cardsWithWarning: warnings }), { mode });

    expect(file.textContent).toBe(shown);
    expect(file.querySelectorAll(SHARED_PARTS.ring)).toHaveLength(warnings === 0 ? 0 : 1);
  });

  it('is a ring that doesn’t grow with the lines', () => {
    const lines = { added: 5000, removed: 5000 };
    const file = renderFile(fileWith(1, { cardsWithWarning: 1, lines }));

    expect(file.querySelector<HTMLElement>(SHARED_PARTS.ring)?.style.width).toBe('12px');
  });

  it('is no number of lines where none can have changed', () => {
    expect(renderFile(fileWith(2, UNCHANGED), { mode: detailed }).textContent).toBe(
      'model/folders.ts2 cards',
    );
  });

  it('is its whole path for the pointer, on the name', () => {
    const file = renderFile(fileWith(1));

    expect(within(file).getByTitle(PATH).textContent).toBe('model/folders.ts');
  });
});

describe('the state of a file in a box', () => {
  it.each([
    { what: 'removed', about: REMOVED, kind: 'removed' },
    { what: 'unchanged', about: UNCHANGED, kind: 'unchanged' },
    { what: 'neither of the two', about: {}, kind: 'changed' },
  ])('is its kind: $what', ({ about, kind }) => {
    expect(renderFile(fileWith(1, about)).dataset.kind).toBe(kind);
  });

  it('is whether its code is open, also when it was removed', () => {
    expect(renderFile(fileWith(1)).getAttribute('aria-current')).toBeNull();
    cleanup();

    const open = renderFile(fileWith(1, REMOVED), { isOpen: true });

    expect(open.getAttribute('aria-current')).toBe('true');
    expect(open.dataset.kind).toBe('removed');
  });
});

describe('a file in a box', () => {
  it('can be found again by its id, and says that it was pressed and has the focus', () => {
    const onPress = vi.fn();
    const onFocus = vi.fn();
    const file = fileWith(1);
    const button = renderFile(file, { onPress, onFocus });

    expect(button.id).toBe(fileIdOf(file));

    fireEvent.click(button);
    expect(onPress.mock.calls).toEqual([[file]]);

    fireEvent.focus(button);
    expect(onFocus.mock.calls).toEqual([[file, button]]);
  });

  it('has another id than any other file', () => {
    const ids = [fileWith(1), fileWith(1, { path: 'src/folders.ts' })].map((file) => {
      const { id } = renderFile(file);

      cleanup();

      return id;
    });

    expect(ids).toEqual([`id-of-${PATH}`, 'id-of-src/folders.ts']);
    expect(fileIdOf(fileWith(1))).not.toBe(fileIdOf(fileWith(1, { path: 'src/folders.ts' })));
  });
});

describe('what a screen reader says of a file in a box', () => {
  it.each([
    { what: 'its cards', mode: compact, cards: 22, about: {}, words: '22 cards' },
    {
      what: 'one with a warning',
      mode: compact,
      cards: 1,
      about: { cardsWithWarning: 1 },
      words: '1 card, 1 with a warning',
    },
    {
      what: 'that it was removed',
      mode: compact,
      cards: 2,
      about: REMOVED,
      words: '2 cards, removed',
    },
    {
      what: 'that it is unchanged',
      mode: compact,
      cards: 2,
      about: UNCHANGED,
      words: '2 cards, unchanged',
    },
    {
      what: 'its lines, detailed',
      mode: detailed,
      cards: 22,
      about: {},
      words: '22 cards, 31 lines added, 4 removed',
    },
    {
      what: 'all of it, detailed',
      mode: detailed,
      cards: 22,
      about: { ...REMOVED, cardsWithWarning: 3 },
      words: '22 cards, 3 with a warning, removed, 40 lines removed',
    },
    {
      what: 'that no line changed, detailed',
      mode: detailed,
      cards: 1,
      about: { lines: { added: 0, removed: 0 } },
      words: '1 card, no changed line',
    },
    {
      what: 'no lines of unchanged code, detailed',
      mode: detailed,
      cards: 2,
      about: UNCHANGED,
      words: '2 cards, unchanged',
    },
  ])('is its path, and then $what', ({ mode, cards, about, words }) => {
    renderFile(fileWith(cards, about), { mode });

    expect(screen.getByRole('button', { name: `${PATH}, ${words}` })).toBeDefined();
  });

  it('has characters that can’t be seen in the path written out', () => {
    const shownPaths = HIDDEN_TEXT.map(({ text }) => {
      const file = renderFile(fileWith(1, { path: `src/${text}.ts` }));
      const paths = [file.getAttribute('aria-label'), within(file).getByTitle(/^src/u).title];

      cleanup();

      return paths;
    });

    expect(shownPaths).toEqual(
      HIDDEN_TEXT.map(({ shown }) => [`src/${shown}.ts, 1 card`, `src/${shown}.ts`]),
    );
  });

  it('is said once: all that is drawn is hidden from it, and the button has no title', () => {
    const file = renderFile(fileWith(1));

    expect([...file.children].map((part) => part.getAttribute('aria-hidden'))).toEqual(['true']);
    expect(file.title).toBe('');
  });
});

const lookOf = (way: LinkWay, steps: number): FrameLook => ({ state: FrameState.lit, way, steps });

describe('a file beside a pick', () => {
  it.each<{ what: string; look: FrameLook; words: string; ends: string[] }>([
    { what: 'nothing is picked', look: PLAIN, words: '', ends: [] },
    { what: 'picked', look: { state: FrameState.picked }, words: ', picked', ends: [] },
    {
      what: 'uses the pick',
      look: lookOf(LinkWay.in, 1),
      words: ', incoming, 1 step away',
      ends: ['dot'],
    },
    {
      what: 'the pick uses it',
      look: lookOf(LinkWay.out, 1),
      words: ', outgoing, 1 step away',
      ends: ['arrowhead'],
    },
    {
      what: 'both ways',
      look: lookOf(LinkWay.both, 1),
      words: ', both ways, 1 step away',
      ends: ['dot', 'arrowhead'],
    },
    {
      what: 'further on',
      look: lookOf(LinkWay.both, 2),
      words: ', both ways, further on, 2 steps away',
      ends: ['dot', 'arrowhead'],
    },
    {
      what: 'at a picked line',
      look: { state: FrameState.end },
      words: ', end of the picked line',
      ends: [],
    },
    { what: 'dimmed', look: { state: FrameState.dimmed }, words: '', ends: [] },
  ])('says its state at the end of its name, and has the ends of its line: $what', (state) => {
    const file = renderFile(fileWith(22), { look: state.look });
    const ends = [...file.querySelectorAll<HTMLElement>(SHARED_PARTS.lineEnd)];

    expect(file.getAttribute('aria-label')).toBe(`${PATH}, 22 cards${state.words}`);
    expect(ends.map(({ dataset }) => dataset.lineEnd)).toEqual(state.ends);
    expect(file.textContent).toBe('model/folders.ts22');
  });

  it.each([
    { about: REMOVED, kind: 'removed' },
    { about: UNCHANGED, kind: 'unchanged' },
  ])('still says that it is $kind', ({ about, kind }) => {
    const file = renderFile(fileWith(2, about), { look: lookOf(LinkWay.in, 1) });

    expect(file.getAttribute('aria-label')).toBe(
      `${PATH}, 2 cards, ${kind}, incoming, 1 step away`,
    );
    expect(file.dataset.kind).toBe(kind);
    expect(file.dataset.lit).toBe('in');
  });
});
