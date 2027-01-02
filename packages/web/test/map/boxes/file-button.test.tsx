import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeSquaresInFile as placesOfSquares } from '../../../src/map/boxes/box-sizes.js';
import { FileButton } from '../../../src/map/boxes/file-button.js';
import { CardMode } from '../../../src/map/card-text.js';
import type { GroupFile } from '../../../src/model/file-groups.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { FrameState, PLAIN, type FrameLook } from '../../../src/ui/frame.js';
import { fileOfCards } from '../../helpers/cards-of-a-file.js';
import { HIDDEN_TEXT } from '../../helpers/hidden-text.js';
import { SHARED_PARTS } from '../../helpers/parts.js';

afterEach(cleanup);

const NOTHING = (): void => undefined;
const PLACE = { x: 12, y: 46, width: 180, height: 28 };
const PATH = 'packages/web/src/model/folders.ts';

/** With so many cards, or with one for each letter, as `fileOfCards` reads them. */
function fileWith(cards: number | string, about: Partial<GroupFile> = {}): GroupFile {
  const file = fileOfCards(typeof cards === 'string' ? cards : 'c'.repeat(cards));

  return { ...file, path: PATH, lines: { added: 31, removed: 4 }, ...about };
}

type FileProps = Partial<Omit<ComponentProps<typeof FileButton>, 'file'>>;

/** The map gives each file its id. */
const fileIdOf = ({ path }: GroupFile): string => `id-of-${path}`;

function renderFile(file: GroupFile, props: FileProps = {}): HTMLElement {
  render(
    <FileButton
      id={fileIdOf(file)}
      file={{
        file,
        name: 'model/folders.ts',
        ...PLACE,
        squares: placesOfSquares(file, PLACE, props.mode ?? CardMode.compact),
      }}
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
const NO_LINES = { lines: { added: 0, removed: 0 } };

/** `x` for one that is filled, and `!` for a dot. */
const squaresIn = (file: HTMLElement): string[] =>
  [...file.querySelectorAll<HTMLElement>(SHARED_PARTS.square)].map(
    (square) =>
      `${square.dataset.isReviewed === 'true' ? 'x' : ''}${square.childElementCount === 0 ? '' : '!'}`,
  );

const ringsIn = (file: HTMLElement): number => file.querySelectorAll(SHARED_PARTS.ring).length;

describe('what a file in a box shows', () => {
  it.each([
    { what: 'compact', mode: compact, cards: 'c'.repeat(22), shown: 'model/folders.ts' },
    { what: 'compact, with warnings', mode: compact, cards: 'cCcC', shown: 'model/folders.ts' },
    {
      what: 'detailed',
      mode: detailed,
      cards: 'c'.repeat(22),
      shown: 'model/folders.ts+31 −4',
    },
    {
      what: 'detailed, with warnings',
      mode: detailed,
      cards: 'cCcC',
      shown: 'model/folders.ts+31 −4',
    },
  ])('is its short name, and a square for each card: $what', ({ mode, cards, shown }) => {
    const file = renderFile(fileWith(cards), { mode });

    expect(file.textContent).toBe(shown);
    expect(squaresIn(file)).toEqual(cards.split('').map((card) => (card === 'C' ? '!' : '')));
    expect(ringsIn(file)).toBe(0);
  });

  it('is a filled square for each card that was reviewed, in reading order', () => {
    const file = renderFile(fileWith('cCCc'), { marks: [false, false, true, true] });

    expect(squaresIn(file)).toEqual(['', '!', 'x!', 'x']);
  });

  it('is no square for unchanged code, whose warning keeps the ring', () => {
    const file = renderFile(fileWith('cuC'), { marks: [true, false] });

    expect(squaresIn(file)).toEqual(['x', '!']);
    expect(ringsIn(file)).toBe(0);
    cleanup();

    const withRing = renderFile(fileWith('cUu'));

    expect(squaresIn(withRing)).toEqual(['']);
    expect(ringsIn(withRing)).toBe(1);
  });

  it.each([
    { mode: compact, cards: 'uu', shown: 'model/folders.ts2', rings: 0 },
    { mode: compact, cards: 'uU', shown: 'model/folders.ts2', rings: 1 },
    { mode: detailed, cards: 'uu', shown: 'model/folders.ts2 cards', rings: 0 },
    { mode: detailed, cards: 'uU', shown: 'model/folders.ts2 cards1', rings: 1 },
  ])('is its number of cards where all are unchanged: $mode, $cards', (unchanged) => {
    const file = renderFile(fileWith(unchanged.cards, NO_LINES), { mode: unchanged.mode });

    expect(file.textContent).toBe(unchanged.shown);
    expect(squaresIn(file)).toEqual([]);
    expect(ringsIn(file)).toBe(unchanged.rings);
  });

  it('is a ring that doesn’t grow with the lines', () => {
    const lines = { added: 5000, removed: 5000 };
    const file = renderFile(fileWith('cU', { lines }));

    expect(file.querySelector<HTMLElement>(SHARED_PARTS.ring)?.style.width).toBe('12px');
  });

  it('has its squares where they were counted to be, from its own corner', () => {
    const [first, last] = [
      ...renderFile(fileWith(2)).querySelectorAll<HTMLElement>(SHARED_PARTS.square),
    ];

    // Its frame is 1 wide, and what stands in it counts from inside that.
    expect([first, last].map((square) => [square?.style.left, square?.style.top])).toEqual([
      ['151px', '9px'],
      ['162px', '9px'],
    ]);
  });

  it('is its whole path for the pointer, on the name', () => {
    const file = renderFile(fileWith(1));

    expect(within(file).getByTitle(PATH).textContent).toBe('model/folders.ts');
  });
});

describe('the state of a file in a box', () => {
  it.each([
    { what: 'removed', cards: 'c', about: REMOVED, kind: 'removed' },
    { what: 'unchanged', cards: 'u', about: NO_LINES, kind: 'unchanged' },
    { what: 'neither of the two', cards: 'c', about: {}, kind: 'changed' },
  ])('is its kind: $what', ({ cards, about, kind }) => {
    expect(renderFile(fileWith(cards, about)).dataset.kind).toBe(kind);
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
    { what: 'its cards', mode: compact, cards: 22, about: {}, words: '22 cards, 0 of 22 reviewed' },
    {
      what: 'one with a warning',
      mode: compact,
      cards: 'C',
      about: {},
      words: '1 card, 0 of 1 reviewed, 1 with a warning',
    },
    {
      what: 'that it was removed',
      mode: compact,
      cards: 2,
      about: REMOVED,
      words: '2 cards, 0 of 2 reviewed, removed',
    },
    {
      what: 'that it is unchanged',
      mode: compact,
      cards: 'uu',
      about: NO_LINES,
      words: '2 cards, unchanged',
    },
    {
      what: 'how many of its changed cards are reviewed',
      mode: compact,
      cards: 'cUcc',
      about: {},
      marks: [true, false, true],
      words: '4 cards, 2 of 3 reviewed, 1 with a warning',
    },
    {
      what: 'its lines, detailed',
      mode: detailed,
      cards: 22,
      about: {},
      words: '22 cards, 0 of 22 reviewed, 31 lines added, 4 removed',
    },
    {
      what: 'all of it, detailed',
      mode: detailed,
      cards: 'CCCc',
      about: REMOVED,
      words: '4 cards, 0 of 4 reviewed, 3 with a warning, removed, 40 lines removed',
    },
    {
      what: 'that no line changed, detailed',
      mode: detailed,
      cards: 1,
      about: NO_LINES,
      words: '1 card, 0 of 1 reviewed, no changed line',
    },
    {
      what: 'no lines of unchanged code, detailed',
      mode: detailed,
      cards: 'uu',
      about: NO_LINES,
      words: '2 cards, unchanged',
    },
  ])('is its path, and then $what', ({ mode, cards, about, marks, words }) => {
    renderFile(fileWith(cards, about), { mode, ...(marks && { marks }) });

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
      HIDDEN_TEXT.map(({ shown }) => [
        `src/${shown}.ts, 1 card, 0 of 1 reviewed`,
        `src/${shown}.ts`,
      ]),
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

    expect(file.getAttribute('aria-label')).toBe(
      `${PATH}, 22 cards, 0 of 22 reviewed${state.words}`,
    );
    expect(ends.map(({ dataset }) => dataset.lineEnd)).toEqual(state.ends);
    expect(file.textContent).toBe('model/folders.ts');
    expect(squaresIn(file)).toHaveLength(22);
  });

  it.each([
    { cards: 'cc', about: REMOVED, kind: 'removed', words: ', 0 of 2 reviewed' },
    { cards: 'uu', about: NO_LINES, kind: 'unchanged', words: '' },
  ])('still says that it is $kind', ({ cards, about, kind, words }) => {
    const file = renderFile(fileWith(cards, about), { look: lookOf(LinkWay.in, 1) });

    expect(file.getAttribute('aria-label')).toBe(
      `${PATH}, 2 cards${words}, ${kind}, incoming, 1 step away`,
    );
    expect(file.dataset.kind).toBe(kind);
    expect(file.dataset.lit).toBe('in');
  });
});
