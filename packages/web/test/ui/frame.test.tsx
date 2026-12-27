import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LinkWay } from '../../src/model/link-way.js';
import { PickedKind } from '../../src/model/paths.js';
import { MapNodeKind } from '../../src/model/story-tree.js';
import {
  BoxFrame,
  BoxKind,
  CardFrame,
  CardKind,
  CardSample,
  FrameState,
  GroupFrame,
  PLAIN,
  type FrameLook,
} from '../../src/ui/frame.js';

afterEach(cleanup);

const NOTHING = (): void => undefined;
const PLACE = { left: 24, top: 58, width: 216, height: 120 };

function renderCard(state: Partial<ComponentProps<typeof CardFrame>> = {}): HTMLElement {
  render(
    <CardFrame
      id="map-tax"
      name="tax, changed"
      kind={MapNodeKind.changed}
      place={PLACE}
      hasFact={undefined}
      isOnPath={undefined}
      isOpen={false}
      describedBy={undefined}
      onPress={NOTHING}
      onFocus={NOTHING}
      {...state}
    >
      tax
    </CardFrame>,
  );

  return screen.getByRole('button', { name: 'tax, changed' });
}

function renderBox(state: Partial<ComponentProps<typeof BoxFrame>> = {}): HTMLElement {
  render(
    <BoxFrame
      kind={BoxKind.story}
      place={PLACE}
      isOpen={false}
      hasFact={undefined}
      isOnPath={undefined}
      {...state}
    >
      Story 1
    </BoxFrame>,
  );

  return screen.getByText('Story 1');
}

const MARKS = [
  { hasFact: undefined, isOnPath: undefined, isLeftOut: false },
  { hasFact: true, isOnPath: true, isLeftOut: false },
  { hasFact: false, isOnPath: undefined, isLeftOut: true },
  { hasFact: true, isOnPath: false, isLeftOut: true },
];

const inWords = (mark: boolean | undefined): string | undefined => mark?.toString();

describe('the frame of a card', () => {
  it.each(Object.values(MapNodeKind))('is a button that says its kind: %s', (kind) => {
    const card = renderCard({ kind });

    expect(card.id).toBe('map-tax');
    expect(card.dataset.kind).toBe(kind);
    expect(card.textContent).toBe('tax');
  });

  it('has a kind for removed code too, beside those of the cards of a story', () => {
    expect(Object.values(CardKind)).toEqual([...Object.values(MapNodeKind), 'removed']);
    expect(renderCard({ kind: CardKind.removed }).dataset.kind).toBe('removed');
  });

  it('says when its code is open, and what describes it', () => {
    const about = 'about-the-path';

    expect(renderCard().getAttribute('aria-current')).toBeNull();
    cleanup();

    const open = renderCard({ isOpen: true, describedBy: about });

    expect(open.getAttribute('aria-current')).toBe('true');
    expect(open.getAttribute('aria-describedby')).toBe(about);
  });

  it.each(MARKS)(
    'has the fact: $hasFact, is on the path: $isOnPath, so it is dimmed: $isLeftOut',
    ({ hasFact, isOnPath, isLeftOut }) => {
      const { dataset } = renderCard({ hasFact, isOnPath });

      expect(dataset.hasFact).toBe(inWords(hasFact));
      expect(dataset.isOnPath).toBe(inWords(isOnPath));
      expect(dataset.isDimmed).toBe(String(isLeftOut));
    },
  );

  it('says that it was pressed, and which one has the focus', () => {
    const onPress = vi.fn();
    const onFocus = vi.fn();
    const card = renderCard({ onPress, onFocus });

    fireEvent.click(card);
    expect(onPress).toHaveBeenCalledOnce();

    fireEvent.focus(card);
    expect(onFocus.mock.calls).toEqual([[card]]);
  });
});

describe('the frame of a box', () => {
  it.each([
    { kind: BoxKind.story, isOpen: false },
    { kind: BoxKind.folder, isOpen: true },
  ])('says its kind: $kind, and whether it is open: $isOpen', ({ kind, isOpen }) => {
    const { dataset } = renderBox({ kind, isOpen });

    expect(dataset.kind).toBe(kind);
    expect(dataset.open).toBe(String(isOpen));
  });

  it.each(MARKS)(
    'has the fact: $hasFact, is on the path: $isOnPath, so it is dimmed: $isLeftOut',
    ({ hasFact, isOnPath, isLeftOut }) => {
      const { dataset } = renderBox({ hasFact, isOnPath });

      expect(dataset.hasFact).toBe(inWords(hasFact));
      expect(dataset.isOnPath).toBe(inWords(isOnPath));
      expect(dataset.isDimmed).toBe(String(isLeftOut));
    },
  );

  it('leaves both to its cards while it is open', () => {
    const { dataset } = renderBox({ hasFact: true, isOnPath: false, isOpen: true });

    expect(dataset.hasFact).toBeUndefined();
    expect(dataset.isOnPath).toBeUndefined();
    expect(dataset.isDimmed).toBe('false');
  });
});

describe('the frame of a group of files', () => {
  it('is a group with a name and an id, and can’t be closed', () => {
    render(
      <GroupFrame id="map-group" name="Group tax, 2 files" place={PLACE}>
        tax
      </GroupFrame>,
    );

    const group = screen.getByRole('group', { name: 'Group tax, 2 files' });

    expect(group.id).toBe('map-group');
    expect(group.dataset.kind).toBe(BoxKind.group);
    expect(group.dataset.open).toBeUndefined();
    expect(group.textContent).toBe('tax');
  });
});

describe('the sample of a card', () => {
  it('shows a state, and is neither read out nor pressed', () => {
    const { container } = render(
      <>
        <CardSample kind={MapNodeKind.unchanged} />
        <CardSample isOpen />
        <CardSample hasFact={false} />
        <CardSample isOnPath picked={PickedKind.circle} />
        <CardSample isOnPath={false} />
      </>,
    );

    const samples = [...container.querySelectorAll('span')];

    expect(samples.map(({ dataset }) => Object.fromEntries(Object.entries(dataset)))).toEqual([
      { kind: 'unchanged' },
      { isOpen: 'true' },
      { hasFact: 'false' },
      { isOnPath: 'true', picked: 'circle' },
      { isOnPath: 'false' },
    ]);
    expect(samples.every((sample) => sample.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('the frame of what shows its links with a pick', () => {
  const NONE = {
    showsLinks: 'true',
    isPicked: 'false',
    isAround: 'false',
    isEnd: 'false',
    isFurther: 'false',
    isDimmed: 'false',
  };

  const LOOKS: { what: string; look: FrameLook; says: Record<string, string> }[] = [
    { what: 'nothing', look: PLAIN, says: {} },
    { what: 'picked', look: { state: FrameState.picked }, says: { isPicked: 'true' } },
    { what: 'around it', look: { state: FrameState.around }, says: { isAround: 'true' } },
    { what: 'an end', look: { state: FrameState.end }, says: { isEnd: 'true' } },
    { what: 'dimmed', look: { state: FrameState.dimmed }, says: { isDimmed: 'true' } },
    ...Object.values(LinkWay).flatMap((way) => [
      { what: way, look: { state: FrameState.lit, way, steps: 1 }, says: { lit: way } },
      {
        what: `${way}, further on`,
        look: { state: FrameState.lit, way, steps: 2 },
        says: { lit: way, isFurther: 'true' },
      },
    ]),
  ];

  const saysOf = ({ dataset }: HTMLElement): Record<string, string | undefined> =>
    Object.fromEntries(
      Object.entries(dataset).filter(([name]) => !['kind', 'open'].includes(name)),
    );

  function renderGroup(look: FrameLook): HTMLElement {
    render(
      <GroupFrame id={undefined} name="Group tax" place={PLACE} look={look}>
        tax
      </GroupFrame>,
    );

    return screen.getByRole('group');
  }

  it.each(LOOKS)('says its state, a file and a box alike: $what', ({ look, says }) => {
    const parts = [
      () => renderCard({ look }),
      () => renderBox({ look }),
      () => renderBox({ look, isOpen: true }),
      () => renderGroup(look),
    ].map((draw) => {
      const drawn = saysOf(draw());

      cleanup();

      return drawn;
    });

    expect(parts).toEqual(parts.map(() => ({ ...NONE, ...says })));
  });

  it('is dimmed by the pick alone while there is one', () => {
    const withoutFact = (look: FrameLook): (string | undefined)[] =>
      [renderCard({ look, hasFact: false }), renderBox({ look, hasFact: false })].map(
        ({ dataset }) => dataset.isDimmed,
      );

    expect(withoutFact({ state: FrameState.picked })).toEqual(['false', 'false']);
    cleanup();
    expect(withoutFact(PLAIN)).toEqual(['true', 'true']);
  });

  it('is not there on a map that shows no links', () => {
    expect(saysOf(renderCard())).toEqual({ isDimmed: 'false' });
    expect(saysOf(renderBox())).toEqual({ isDimmed: 'false' });
  });
});
