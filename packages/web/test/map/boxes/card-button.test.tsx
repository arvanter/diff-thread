import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardButton } from '../../../src/map/boxes/card-button.js';
import cardStyles from '../../../src/map/boxes/card-button.module.css';
import type { CardInBox } from '../../../src/map/boxes/card-in-box.js';
import nameStyles from '../../../src/map/boxes/name-in-box.module.css';
import { CardMode } from '../../../src/map/card-text.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { FrameState, PLAIN, type FrameLook } from '../../../src/ui/frame.js';
import {
  EVERY_MARK,
  PATH_OF_CARDS,
  madeUpCard,
  type CardChange,
} from '../../helpers/card-in-a-file.js';
import { found } from '../../helpers/found.js';
import { HIDDEN_TEXT } from '../../helpers/hidden-text.js';
import { SHARED_PARTS } from '../../helpers/parts.js';
import { rulesOf, styled } from '../../helpers/styled.js';

afterEach(cleanup);

const NOTHING = (): void => undefined;
const PLACE = { x: 8, y: 36, width: 180, height: 28 };
const { compact, detailed } = CardMode;

type CardProps = ComponentProps<typeof CardButton>;

function propsOf(content: CardInBox, props: Partial<CardProps> = {}): CardProps {
  return {
    id: 'the-card',
    card: { content, ...PLACE },
    mode: compact,
    isOpen: false,
    onPress: NOTHING,
    onFocus: NOTHING,
    ...props,
  };
}

function renderCard(content: CardInBox, props: Partial<CardProps> = {}): HTMLElement {
  render(<CardButton {...propsOf(content, props)} />);

  return screen.getByRole('button');
}

const lookOf = (way: LinkWay, steps: number): FrameLook => ({ state: FrameState.lit, way, steps });

describe('what a card in an opened box shows', () => {
  it('is its name when it is compact, with a ring for a warning', () => {
    const plain = renderCard(madeUpCard({ users: 4 }));

    expect(plain.textContent).toBe('Folder');
    expect(plain.querySelector(SHARED_PARTS.ring)).toBeNull();
    cleanup();

    const warned = renderCard(madeUpCard({ notes: EVERY_MARK }));

    expect(warned.textContent).toBe('Folder');
    expect(warned.querySelectorAll(SHARED_PARTS.ring)).toHaveLength(1);
  });

  it('is also what it is when it is detailed, how much changed, its users and its marks', () => {
    const card = renderCard(madeUpCard({ notes: EVERY_MARK, users: 4 }), { mode: detailed });
    const [face] = card.children;
    const [name, details] = face?.children ?? [];

    expect(name?.textContent).toBe('Folder');
    expect(card.querySelectorAll(SHARED_PARTS.ring)).toHaveLength(1);
    expect([...(details?.children ?? [])].map(({ textContent }) => textContent)).toEqual([
      'function, changed',
      '+31 −4',
      'referenced by 4',
      'callers not updated',
      'circular',
      '2 gaps',
      'no changed test',
    ]);
  });

  it.each([
    { change: 'added', kind: 'changed', shown: 'Folderfunction, added+31 −4' },
    { change: 'removed', kind: 'removed', shown: 'Folderfunction, removed+31 −4' },
    { change: 'unchanged', kind: 'unchanged', shown: 'Folderunchanged code' },
  ] as const)('is only what there is of it, and its kind: $change', ({ change, kind, shown }) => {
    const card = renderCard(madeUpCard({ change }), { mode: detailed });

    expect(card.textContent).toBe(shown);
    expect(card.dataset.kind).toBe(kind);
  });

  it('is the end of a long name cut, and all of it for the pointer', () => {
    const name = 'n'.repeat(40);
    const card = renderCard(madeUpCard({ name }));

    expect(within(card).getByTitle(name).textContent).toBe(`${'n'.repeat(33)}…`);
  });

  it('is the part before its name', () => {
    expect(renderCard(madeUpCard({ name: 'Folder.<template>' })).textContent).toBe(
      'template of Folder',
    );
  });

  it('is in its place, inside the line around its file', () => {
    const { left, top, width, height } = renderCard(madeUpCard()).style;

    expect([left, top, width, height]).toEqual(['7px', '35px', '180px', '28px']);
  });
});

describe('what a screen reader says of a card in an opened box', () => {
  it.each([
    { what: 'compact', mode: compact, lines: '' },
    { what: 'detailed', mode: detailed, lines: '31 lines added, 4 removed, ' },
  ])('is all that the card says, after its name and its file: $what', ({ mode, lines }) => {
    const card = renderCard(madeUpCard({ notes: EVERY_MARK, users: 4 }), {
      mode,
      look: { state: FrameState.picked },
    });

    expect(card.getAttribute('aria-label')).toBe(
      `Folder, ${PATH_OF_CARDS}, function, changed, ${lines}referenced by 4, callers not updated, circular, 2 gaps, no changed test, picked`,
    );
  });

  it('is another name for two cards of one name in two files', () => {
    const labels = ['src/tax.ts', 'src/pay/tax.ts'].map((path) => {
      const label = renderCard(madeUpCard({ path })).getAttribute('aria-label');

      cleanup();

      return label;
    });

    expect(labels).toEqual([
      'Folder, src/tax.ts, function, changed',
      'Folder, src/pay/tax.ts, function, changed',
    ]);
  });

  it('is the whole of a long name, with characters that can’t be seen written out', () => {
    const labels = HIDDEN_TEXT.map(({ text }) => {
      const label = renderCard(
        madeUpCard({ name: `${'n'.repeat(40)}${text}`, path: `src/${text}.ts` }),
      ).getAttribute('aria-label');

      cleanup();

      return label;
    });

    expect(labels).toEqual(
      HIDDEN_TEXT.map(
        ({ shown }) => `${'n'.repeat(40)}${shown}, src/${shown}.ts, function, changed`,
      ),
    );
  });

  it('is said once: all that is drawn is hidden from it', () => {
    const card = renderCard(madeUpCard({ notes: EVERY_MARK }), {
      mode: detailed,
      look: lookOf(LinkWay.both, 1),
    });

    expect([...card.children].map((part) => part.getAttribute('aria-hidden'))).toEqual([
      'true',
      'true',
      'true',
    ]);
  });
});

describe('a card in an opened box beside a pick', () => {
  const LOOKS: { what: string; look: FrameLook; words: string; ends: string[] }[] = [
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
      look: lookOf(LinkWay.in, 3),
      words: ', incoming, further on, 3 steps away',
      ends: ['dot'],
    },
    {
      what: 'at a picked line',
      look: { state: FrameState.end },
      words: ', end of the picked line',
      ends: [],
    },
    { what: 'dimmed', look: { state: FrameState.dimmed }, words: '', ends: [] },
  ];

  it.each(LOOKS)(
    'says its state in words, and has the ends of its links: $what',
    ({ look, words, ends }) => {
      for (const mode of [compact, detailed]) {
        cleanup();

        const card = renderCard(madeUpCard({ change: 'unchanged' }), { look, mode });
        const drawn = [...card.querySelectorAll<HTMLElement>(SHARED_PARTS.lineEnd)];

        expect(card.getAttribute('aria-label')).toBe(
          `Folder, ${PATH_OF_CARDS}, unchanged code${words}`,
        );
        expect(drawn.map(({ dataset }) => dataset.lineEnd)).toEqual(ends);
        expect(card.dataset.isDimmed).toBe(String(look.state === FrameState.dimmed));
        expect(card.textContent).toBe(mode === compact ? 'Folder' : 'Folderunchanged code');
      }
    },
  );
});

describe('the look of the words on a card in an opened box', () => {
  const RULES = [
    rulesOf('map/boxes/card-button.module.css', cardStyles),
    rulesOf('map/boxes/name-in-box.module.css', nameStyles),
  ].join('\n');

  function wordsOf(change: CardChange, look: FrameLook): HTMLElement[][] {
    cleanup();
    render(<style>{RULES}</style>);

    const card = renderCard(madeUpCard({ change, notes: EVERY_MARK }), { mode: detailed, look });
    const [row, details] = found(card.children[0]).children;

    return [
      [found(row?.children[0]) as HTMLElement],
      [...found(details).children].map((detail) => detail as HTMLElement),
    ];
  }

  const { plain, dimmed, picked } = FrameState;

  const NAMES: [CardChange, FrameState, string[]][] = [
    ['modified', plain, ['as around it', '', '500']],
    ['removed', plain, ['var(--del)', 'line-through', '500']],
    ['unchanged', plain, ['var(--mute)', '', '500']],
    ['modified', dimmed, ['var(--mute)', '', '500']],
    ['removed', dimmed, ['var(--mute)', 'line-through', '500']],
    ['modified', picked, ['as around it', '', '600']],
    ['removed', picked, ['var(--del)', 'line-through', '600']],
  ];

  it.each(NAMES)(
    'tells by more than its color what its name is: %s, %s',
    (change, state, expected) => {
      const [[name] = []] = wordsOf(change, { state } as FrameLook);
      const [color = '', ...others] = styled(found(name), [
        ...['color', 'text-decoration', 'font-weight'],
      ]);

      expect([color.startsWith('var(') ? color : 'as around it', ...others]).toEqual(expected);
    },
  );

  it('has the color of a warning for those marks alone, and none of its own when dimmed', () => {
    const warningsWith = (state: FrameState): (string | null)[] => {
      const [, details = []] = wordsOf('modified', { state } as FrameLook);

      return details
        .filter((detail) => styled(detail, ['color'])[0] === 'var(--risk)')
        .map(({ textContent }) => textContent);
    };

    expect(warningsWith(plain)).toEqual(['callers not updated', 'circular', '2 gaps']);
    expect(warningsWith(dimmed)).toEqual([]);
  });
});

describe('a press on a card in an opened box', () => {
  it('and the focus call with its code, once for a double press', () => {
    const [onPress, onFocus] = [vi.fn(), vi.fn()];
    const content = madeUpCard();
    const card = renderCard(content, { onPress, onFocus });

    expect(card.id).toBe('the-card');

    fireEvent.click(card, { detail: 1 });
    fireEvent.click(card, { detail: 2 });
    expect(onPress.mock.calls).toEqual([[content.card]]);

    fireEvent.focus(card);
    expect(onFocus.mock.calls).toEqual([[content.card, card]]);
  });
});

describe('drawing a card in an opened box again', () => {
  /** Only drawing it reads what it shows. */
  function isDrawnAgain(before: CardProps, after: Partial<CardProps>): boolean {
    let timesRead = 0;
    const { content, ...place } = before.card;
    const card = {
      ...place,
      get content() {
        timesRead += 1;

        return content;
      },
    };
    const { rerender } = render(<CardButton {...before} card={card} />);

    expect(timesRead).toBeGreaterThan(0);
    timesRead = 0;
    rerender(<CardButton {...before} card={card} {...after} />);

    return timesRead > 0;
  }

  it('isn’t needed for a look that says the same', () => {
    const props = propsOf(madeUpCard());
    const lit = lookOf(LinkWay.in, 2);

    expect(isDrawnAgain({ ...props, look: lit }, { look: { ...lit } })).toBe(false);
    cleanup();
    expect(isDrawnAgain(props, { look: { ...PLAIN } })).toBe(false);
  });

  const CHANGES: [string, Partial<CardProps>][] = [
    ['its state', { look: { state: FrameState.dimmed } }],
    ['its way', { look: lookOf(LinkWay.out, 2) }],
    ['how far it is', { look: lookOf(LinkWay.in, 3) }],
    ['whether its code is open', { isOpen: true }],
    ['the kind of cards', { mode: detailed }],
    ['what a press calls', { onPress: () => undefined }],
    ['what the focus calls', { onFocus: () => undefined }],
    ['its id', { id: 'another-card' }],
  ];

  it.each(CHANGES)('is needed when this is another: %s', (_, change) => {
    const props = propsOf(madeUpCard(), { look: lookOf(LinkWay.in, 2) });

    expect(isDrawnAgain(props, change)).toBe(true);
  });

  it('is needed when it moves, or shows another card', () => {
    const props = propsOf(madeUpCard());
    const { rerender } = render(<CardButton {...props} />);

    rerender(<CardButton {...props} card={{ ...props.card, x: 100 }} />);
    expect(screen.getByRole('button').style.left).toBe('99px');

    rerender(<CardButton {...props} card={{ ...PLACE, content: madeUpCard({ name: 'other' }) }} />);
    expect(screen.getByRole('button').textContent).toBe('other');
  });

  it('brings the stripe of open code and takes it away, while its look stays', () => {
    const props = propsOf(madeUpCard());
    const { rerender } = render(<CardButton {...props} />);
    const current = [true, false].map((isOpen) => {
      rerender(<CardButton {...props} isOpen={isOpen} />);

      return screen.getByRole('button').getAttribute('aria-current');
    });

    expect(current).toEqual(['true', null]);
  });
});
