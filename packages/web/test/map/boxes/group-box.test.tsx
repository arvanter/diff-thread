import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GroupBox } from '../../../src/map/boxes/group-box.js';
import { groupLayouts, type PlacedGroup } from '../../../src/map/boxes/group-layout.js';
import { CardMode } from '../../../src/map/card-text.js';
import type { GroupLook } from '../../../src/map/boxes/group-text.js';
import { fileGroups, type FileGroup, type GroupFile } from '../../../src/model/file-groups.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { FrameState, PLAIN, type FrameLook } from '../../../src/ui/frame.js';
import { HIDDEN_TEXT } from '../../helpers/hidden-text.js';
import { madeUpChange } from '../../helpers/made-up-change.js';
import { SHARED_PARTS } from '../../helpers/parts.js';

afterEach(cleanup);

const NOTHING = (): void => undefined;
const ALONE = 'Files on their own';
const { compact, detailed } = CardMode;

/** `send` in `src/pay.ts` is used by code in two other files. */
const PAY = madeUpChange(
  ['pay/send', 'shop/buy', 'pay/log', 'cart/add'],
  'shop/buy > pay/send',
  'cart/add > pay/send',
);

const ON_THEIR_OWN = madeUpChange(['a/one', 'b/two']);

/** So many cards of each file have a warning; a file without a number has none. */
function placed(
  { codes, links } = PAY,
  { mode = compact, warnings = [] }: { mode?: CardMode; warnings?: number[] } = {},
): PlacedGroup {
  const groups = fileGroups(codes, links).map((group): FileGroup => ({
    ...group,
    files: group.files.map((file, i) => ({ ...file, cardsWithWarning: warnings[i] ?? 0 })),
  }));
  const [first] = groupLayouts({ groups, links: [] })(mode).groups;

  if (first === undefined) {
    throw new Error('A change needs a card');
  }

  return first;
}

type BoxProps = Partial<Omit<ComponentProps<typeof GroupBox>, 'group'>>;

/** The map gives each box and each file its id. */
const groupIdOf = ({ files }: FileGroup): string => `id-of-box-${files[0]?.path ?? ''}`;
const fileIdOf = ({ path }: GroupFile): string => `id-of-${path}`;

function renderGroup(group: PlacedGroup, props: BoxProps = {}): HTMLElement {
  render(
    <GroupBox
      id={groupIdOf(group.group)}
      fileIdOf={fileIdOf}
      group={group}
      mode={compact}
      openFile={undefined}
      onPress={NOTHING}
      onFocus={NOTHING}
      {...props}
    />,
  );

  return screen.getByRole('group');
}

const USERS = ['one/a', 'two/b'];

/** By the two others that use it. */
const namedAfter = (code: string): PlacedGroup =>
  placed(madeUpChange([`any/${code}`, ...USERS], ...USERS.map((user) => `${user} > any/${code}`)));

const filesIn = (box: HTMLElement): HTMLElement[] => [
  ...box.querySelectorAll<HTMLElement>(SHARED_PARTS.file),
];

describe('what a screen reader says of a box of files', () => {
  it('is its kind, its name and its numbers', () => {
    renderGroup(placed());

    expect(screen.getByRole('group', { name: 'Group send, 3 files, 4 cards' })).toBeDefined();
  });

  it('is how many cards have a warning too, of all its files', () => {
    renderGroup(placed(PAY, { warnings: [2, 0, 1] }));

    expect(
      screen.getByRole('group', { name: 'Group send, 3 files, 4 cards, 3 with a warning' }),
    ).toBeDefined();
  });

  it('is the whole of a long name, also of a part of a component', () => {
    const name = 'NotificationControllerFactory';

    renderGroup(namedAfter(`${name}.<template>`));

    expect(
      screen.getByRole('group', { name: `Group template of ${name}, 3 files, 3 cards` }),
    ).toBeDefined();
  });

  it('has characters that can’t be seen in its name written out', () => {
    const [hidden] = HIDDEN_TEXT;
    const box = renderGroup(namedAfter(`a${hidden?.text ?? ''}`));

    expect(box.getAttribute('aria-label')).toBe(`Group a${hidden?.shown ?? ''}, 3 files, 3 cards`);
    expect(within(box).getByTitle(`a${hidden?.shown ?? ''}`)).toBeDefined();
  });

  it('is that no link was found, for the files on their own', () => {
    renderGroup(placed(ON_THEIR_OWN, { warnings: [1] }));

    expect(
      screen.getByRole('group', {
        name: `${ALONE}, 2 files, 2 cards, 1 with a warning, no link found to others on the map`,
      }),
    ).toBeDefined();
  });

  it('is each of its files after that, in the order of the group', () => {
    const files = filesIn(renderGroup(placed()));

    expect(files.map((file) => file.getAttribute('aria-label'))).toEqual([
      'src/pay.ts, 2 cards, 0 of 2 reviewed',
      'src/shop.ts, 1 card, 0 of 1 reviewed',
      'src/cart.ts, 1 card, 0 of 1 reviewed',
    ]);
  });
});

describe('what a box of files shows', () => {
  const titleOf = (box: HTMLElement): string => {
    const files = filesIn(box).map((file) => file.textContent);

    return box.textContent.replace(files.join(''), '');
  };

  it('is its name and its number of cards', () => {
    const box = renderGroup(placed());

    expect(titleOf(box)).toBe('send4 cards');
    expect(box.querySelector(SHARED_PARTS.ring)).toBeNull();
  });

  it.each([
    { mode: compact, shown: 'send4 cards' },
    { mode: detailed, shown: 'send4 cards3' },
  ])('is a ring where a card has a warning: $mode', ({ mode, shown }) => {
    const box = renderGroup(placed(PAY, { mode, warnings: [2, 0, 1] }), { mode });
    const rings = [...box.querySelectorAll(SHARED_PARTS.ring)];

    expect(titleOf(box)).toBe(shown);
    expect(rings.filter((ring) => ring.closest(SHARED_PARTS.file) === null)).toHaveLength(1);
    expect(rings).toHaveLength(1);
  });

  it('is a long name without its end, and the whole of it for the pointer', () => {
    const name = 'NotificationControllerFactory';
    const box = renderGroup(namedAfter(`${name}.<template>`));

    expect(titleOf(box)).toBe('template of NotificationControlle…3 cards');
    expect(within(box).getByTitle(`template of ${name}`)).toBeDefined();
  });

  it('is why the files on their own are there', () => {
    const box = renderGroup(placed(ON_THEIR_OWN));

    expect(titleOf(box)).toBe(`${ALONE}2 cardsno link found to others on the map`);
  });
});

describe('a box of files', () => {
  it('can be found by its id, which no other box has, and has nothing to open', () => {
    const { group } = placed();
    const box = renderGroup(placed());

    expect(box.id).toBe(groupIdOf(group));
    expect(box.id).not.toBe(groupIdOf(namedAfter('other').group));
    expect(filesIn(box).map(({ id }) => id)).toEqual(group.files.map(fileIdOf));
    expect(box.dataset.open).toBeUndefined();
  });

  it('has its files where they were worked out, from its own corner', () => {
    const placeOf = ({ style: { left, top, width, height } }: HTMLElement): number[] =>
      [left, top, width, height].map(parseFloat);

    for (const group of [placed(), placed(ON_THEIR_OWN)]) {
      const box = renderGroup(group);

      expect(placeOf(box)).toEqual([group.x, group.y, group.width, group.height]);
      expect(filesIn(box).map(placeOf)).toEqual(
        group.files.map(({ x, y, width, height }) => [x - 1, y - 1, width, height]),
      );

      cleanup();
    }
  });

  it('marks the file whose code is open', () => {
    const files = filesIn(renderGroup(placed(), { openFile: 'src/shop.ts' }));

    expect(files.map((file) => file.getAttribute('aria-current'))).toEqual([null, 'true', null]);
  });

  it('says which of its files was pressed, and which has the focus', () => {
    const onPress = vi.fn();
    const onFocus = vi.fn();
    const group = placed();
    const [, second] = filesIn(renderGroup(group, { onPress, onFocus }));

    if (second === undefined) {
      throw new Error('The box has no second file');
    }

    fireEvent.click(second);
    expect(onPress.mock.calls).toEqual([[group.files[1]?.file]]);

    fireEvent.focus(second);
    expect(onFocus.mock.calls).toEqual([[group.files[1]?.file, second]]);
  });
});

const lookOf = (way: LinkWay, steps: number, furtherOn = 0): GroupLook => ({
  state: FrameState.lit,
  way,
  steps,
  furtherOn,
});

const pressable = { onPress: NOTHING, onFocus: NOTHING };

describe('the title of a box of files', () => {
  it('is no button until the box is told what a press on it does', () => {
    const box = renderGroup(placed());

    expect(within(box).queryByRole('button', { name: /^send/u })).toBeNull();
    expect(box.querySelector(SHARED_PARTS.boxTitle)).toBeNull();
    expect(box.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    expect(box.id).toBe(groupIdOf(placed().group));
  });

  it('is a button with the id of the box when it is told, and hides only what the box says', () => {
    const group = placed(PAY, { warnings: [2] });
    const box = renderGroup(group, { title: pressable });
    const title = within(box).getByRole('button', { name: 'send' });

    expect(title.id).toBe(groupIdOf(group.group));
    expect(box.id).toBe('');
    expect(title.closest('[aria-hidden]')).toBeNull();
    expect(within(box).getByText('4 cards').closest('[aria-hidden]')).not.toBeNull();
    expect(screen.getByRole('group', { name: /^Group send, 3 files, 4 cards/u })).toBe(box);
    expect(title.querySelector('button')).toBeNull();
  });

  it('has the whole of a long name, and that of the files on their own', () => {
    const name = 'NotificationControllerFactory';

    renderGroup(namedAfter(`${name}.<template>`), { title: pressable });
    expect(screen.getByRole('button', { name: `template of ${name}` })).toBeDefined();
    cleanup();

    renderGroup(placed(ON_THEIR_OWN), { title: pressable });
    expect(screen.getByRole('button', { name: ALONE })).toBeDefined();
  });

  it('says which box was pressed or has the focus, and a file in the box doesn’t', () => {
    const onPress = vi.fn();
    const onFocus = vi.fn();
    const group = placed();
    const box = renderGroup(group, { title: { onPress, onFocus } });
    const [file] = filesIn(box);
    const title = within(box).getByRole('button', { name: 'send' });

    if (file === undefined) {
      throw new Error('The box has no file');
    }

    fireEvent.click(file);
    fireEvent.focus(file);
    expect([onPress, onFocus].map(({ mock }) => mock.calls)).toEqual([[], []]);

    fireEvent.click(title);
    expect(onPress.mock.calls).toEqual([[group.group]]);

    fireEvent.focus(title);
    expect(onFocus.mock.calls).toEqual([[group.group, title]]);
  });
});

describe('a box of files beside a pick', () => {
  it.each<{ what: string; look: GroupLook; name: string }>([
    { what: 'nothing is picked', look: PLAIN, name: 'send' },
    { what: 'picked', look: { state: FrameState.picked }, name: 'send, picked' },
    { what: 'around the pick', look: { state: FrameState.around }, name: 'send' },
    {
      what: 'uses the pick',
      look: lookOf(LinkWay.in, 1, 2),
      name: 'send, incoming, 1 step away',
    },
    {
      what: 'the pick uses it',
      look: lookOf(LinkWay.out, 1),
      name: 'send, outgoing, 1 step away',
    },
    {
      what: 'both ways',
      look: lookOf(LinkWay.both, 1),
      name: 'send, both ways, 1 step away',
    },
    {
      what: 'nothing direct',
      look: lookOf(LinkWay.in, 2, 4),
      name: 'send, incoming, 4 further on, 2 steps away',
    },
    {
      what: 'at a picked line',
      look: { state: FrameState.end },
      name: 'send, end of the picked line',
    },
    { what: 'dimmed', look: { state: FrameState.dimmed }, name: 'send' },
  ])('says its state in the name of its button alone: $what', ({ look, name }) => {
    const box = renderGroup(placed(), { look, title: pressable });

    expect(box.querySelector(SHARED_PARTS.boxTitle)?.getAttribute('aria-label')).toBe(name);
    expect(box.getAttribute('aria-label')).toBe('Group send, 3 files, 4 cards');
  });

  it('says how much is further on in place of its cards and its ring, with nothing direct', () => {
    const box = renderGroup(placed(PAY, { warnings: [2] }), { look: lookOf(LinkWay.in, 2, 4) });
    const strip = box.firstElementChild;

    expect(strip?.textContent).toBe('send4 further on');
    expect(strip?.querySelector(SHARED_PARTS.ring)).toBeNull();
  });

  it('keeps its cards and its ring with something direct, also when more is further on', () => {
    const box = renderGroup(placed(PAY, { warnings: [2] }), { look: lookOf(LinkWay.in, 1, 4) });
    const strip = box.firstElementChild;

    expect(strip?.textContent).toBe('send4 cards');
    expect(strip?.querySelector(SHARED_PARTS.ring)).not.toBeNull();
  });

  it('gives each file the state that the map says it has', () => {
    const looks: Readonly<Record<string, FrameLook>> = {
      'src/pay.ts': { state: FrameState.picked },
      'src/shop.ts': { state: FrameState.lit, way: LinkWay.in, steps: 1 },
      'src/cart.ts': { state: FrameState.dimmed },
    };
    const box = renderGroup(placed(), {
      look: { state: FrameState.around },
      lookOfFile: ({ path }) => looks[path] ?? PLAIN,
    });

    expect(box.dataset.isAround).toBe('true');
    expect(
      filesIn(box).map(({ dataset }) => [dataset.isPicked, dataset.lit, dataset.isDimmed]),
    ).toEqual([
      ['true', undefined, 'false'],
      ['false', 'in', 'false'],
      ['false', undefined, 'true'],
    ]);
  });

  it('has its files as with nothing picked while it is picked itself', () => {
    const states = (box: HTMLElement) => filesIn(box).map(({ dataset }) => Object.entries(dataset));
    const before = states(renderGroup(placed()));

    cleanup();

    expect(
      states(renderGroup(placed(), { look: { state: FrameState.picked }, title: pressable })),
    ).toEqual(before);
  });

  it('has what the map puts behind its files before its title and the files', () => {
    const box = renderGroup(placed(), { behind: <i data-testid="glow" /> });
    const behind = screen.getByTestId('glow');

    expect(box.firstElementChild?.contains(behind)).toBe(true);
    expect(box.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    expect(box.firstElementChild?.textContent).toBe('');
  });
});
