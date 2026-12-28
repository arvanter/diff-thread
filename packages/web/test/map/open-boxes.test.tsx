import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LineState, type LineLook } from '../../src/map/boxes/box-line.js';
import boxStyles from '../../src/map/boxes/group-box.module.css';
import { shapeOf } from '../../src/map/boxes/line-shape.js';
import { openLayouts } from '../../src/map/boxes/open-layouts.js';
import { pickOnGroups, plainLine, type PickOnGroups } from '../../src/map/boxes/pick-on-groups.js';
import type { PlacedGroup } from '../../src/map/boxes/group-layout.js';
import { CardMode } from '../../src/map/card-text.js';
import type { Box } from '../../src/map/layout.js';
import labelStyles from '../../src/map/pick/line-label.module.css';
import { spotOnMap, type ShownMap } from '../../src/map/drawn-map.js';
import { MapKind, elementIdOf, firstMapState, pick } from '../../src/map/map-state.js';
import { PickedKind, type Picked } from '../../src/model/paths.js';
import type { FileGroup } from '../../src/model/file-groups.js';
import type { PlacedCode } from '../../src/model/placed-code.js';
import { reviewOf } from '../../src/model/review.js';
import { FrameState, PLAIN, type FrameLook } from '../../src/ui/frame.js';
import { standInForAnimations, type AskedAnimation } from '../helpers/animations.js';
import { found } from '../helpers/found.js';
import {
  inPanel,
  isOpen,
  movingMap,
  panel,
  press,
  status,
  tool,
  viewNow,
} from '../helpers/map-page.js';
import { openOnly, showOpenBoxes } from '../helpers/open-boxes-page.js';
import {
  REVIEW,
  SOURCES,
  boxOf,
  codeOf,
  fileOf,
  lineIn,
  nameOf,
  type BoxName,
} from '../helpers/opened-boxes.js';
import { codeAt, linked } from '../helpers/made-up-change.js';
import { textOf } from '../helpers/page-text.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { ReaderWish, readerWishes } from '../helpers/reader-wishes.js';
import { fullStep, modified, packageOf, story } from '../helpers/review-package.js';
import { changeMap } from '../helpers/section-page.js';
import { rulesOf, styled } from '../helpers/styled.js';

const {
  cardInFile,
  file,
  fileTitle,
  glow,
  group,
  layerOfLines,
  light,
  lineEnd,
  lineOfBoxes,
  openedFile,
  wordsOnLine,
} = SHARED_PARTS;

const layoutWith = openLayouts(SOURCES.groupedFiles, REVIEW.linkedCards);
const OPEN = [boxOf('abch'), boxOf('dei')];
const layoutOf = (mode: CardMode = CardMode.compact): ReturnType<typeof layoutWith> =>
  layoutWith(mode, new Set(OPEN));
const placedIn = (name: BoxName, mode?: CardMode): PlacedGroup =>
  found(layoutOf(mode).groups.find((box) => box.group === boxOf(name)));

const all = (selector: string, inside: Element = movingMap()): HTMLElement[] => [
  ...inside.querySelectorAll<HTMLElement>(selector),
];

const cardNamed = (name: string): PlacedCode =>
  found(REVIEW.cards.find((card) => nameOf(card) === name));
const spotOfCard = (name: string): ReturnType<typeof SOURCES.groupedFiles.spotOf> =>
  SOURCES.groupedFiles.spotOf(cardNamed(name).node.id);
const cardOnMap = (name: string): HTMLElement =>
  found(document.getElementById(elementIdOf(found(spotOfCard(name)))) ?? undefined);

const groupHolding = (name: string): FileGroup =>
  found(SOURCES.groupedFiles.groups.find(({ files }) => files.includes(fileOf(name))));
const fileOnMap = (name: string): HTMLElement =>
  found(
    document.getElementById(elementIdOf({ group: groupHolding(name), file: fileOf(name) })) ??
      undefined,
  );
const boxOnMap = (name: BoxName): HTMLElement =>
  found(
    document.getElementById(elementIdOf({ group: boxOf(name) }))?.closest<HTMLElement>(group) ??
      undefined,
  );

const EDGE = 1;
const READABLE_ZOOM = 0.6;

/** From the corner of what it stands in, whose line is as wide as `edge`. */
function placeOf({ style }: HTMLElement, edge = 0): Box {
  return {
    x: Number.parseFloat(style.left) + edge,
    y: Number.parseFloat(style.top) + edge,
    width: Number.parseFloat(style.width),
    height: Number.parseFloat(style.height),
  };
}

const boxAlone = ({ x, y, width, height }: Box): Box => ({ x, y, width, height });

const pickNow = (picked: Picked): void => {
  changeMap((state) => pick(state, picked));
};

const CARD_PICKED: Picked = { kind: PickedKind.code, code: codeOf('a/pick') };
const FILE_PICKED: Picked = { kind: PickedKind.file, file: fileOf('a') };
const BOX_PICKED: Picked = { kind: PickedKind.group, group: boxOf('abch') };

const pickOf = (picked: Picked): PickOnGroups => found(pickOnGroups(SOURCES, layoutOf(), picked));

const shownLook = ({ dataset }: HTMLElement): string =>
  [
    ...['isPicked', 'isAround', 'isEnd', 'isDimmed', 'isFurther'].filter(
      (each) => dataset[each] === 'true',
    ),
    ...(dataset.lit === undefined ? [] : [dataset.lit]),
  ].join(' ');

const LOOK_NAMES: Partial<Record<FrameState, string>> = {
  [FrameState.picked]: 'isPicked',
  [FrameState.around]: 'isAround',
  [FrameState.end]: 'isEnd',
  [FrameState.dimmed]: 'isDimmed',
};

const lookInNames = (look: FrameLook): string =>
  look.state === FrameState.lit
    ? [...(look.steps > 1 ? ['isFurther'] : []), look.way].join(' ')
    : (LOOK_NAMES[look.state] ?? '');

const LINE_LOOK_NAMES: Partial<Record<LineLook['state'], string>> = {
  [LineState.picked]: 'isPicked',
  [LineState.dimmed]: 'isDimmed',
  [LineState.further]: 'isFurther',
};

const lineLookInNames = (look: LineLook | undefined): string =>
  look === undefined
    ? ''
    : [LINE_LOOK_NAMES[look.state], 'way' in look ? look.way : undefined]
        .filter((name) => name !== undefined)
        .join(' ');

const shownLine = (line: HTMLElement): [path: string, look: string] => [
  line.querySelector('path')?.getAttribute('d') ?? '',
  `${line.closest<HTMLElement>(layerOfLines)?.dataset.strength ?? ''} ${shownLook(line)}`,
];

let asked: AskedAnimation[] = [];

beforeEach(() => {
  readerWishes(ReaderWish.lessMotion);
  asked = standInForAnimations();
});

afterEach(cleanup);

describe('the map with open boxes', () => {
  it('starts without a word on them', () => {
    expect(firstMapState(REVIEW)).not.toHaveProperty('openGroups');
  });

  it.each([CardMode.compact, CardMode.detailed])('has the places of its boxes, %s', (mode) => {
    showOpenBoxes(OPEN);
    press(tool('Cards', mode === CardMode.compact ? 'Compact' : 'Detailed'));

    expect(all(group).map((box) => placeOf(box))).toEqual(layoutOf(mode).groups.map(boxAlone));
  });

  it('keeps them open with other cards, and with the panel open', () => {
    showOpenBoxes(OPEN);

    expect(all(openedFile)).toHaveLength(7);

    press(tool('Cards', 'Detailed'));
    press(screen.getByRole('button', { name: 'Code panel' }));

    expect(isOpen()).toBe(true);
    expect(all(openedFile)).toHaveLength(7);
    expect(all(file)).toHaveLength(2);
  });
});

describe('an opened box on the map', () => {
  it.each([CardMode.compact, CardMode.detailed])(
    'has its files, their cards and its lines in their places, beside a closed one, %s',
    (mode) => {
      showOpenBoxes(OPEN);
      press(tool('Cards', mode === CardMode.compact ? 'Compact' : 'Detailed'));

      for (const name of ['abch', 'dei'] as const) {
        const { files, lines = [] } = placedIn(name, mode);
        const box = boxOnMap(name);
        const opened = all(`:scope > ${openedFile}`, box);

        expect(opened.map((each) => placeOf(each, EDGE))).toEqual(files.map(boxAlone));
        expect(
          opened.map((each) => all(cardInFile, each).map((card) => placeOf(card, EDGE))),
        ).toEqual(files.map(({ cards = [] }) => cards.map(boxAlone)));
        expect(
          all(`${lineOfBoxes} > path:first-child`, box).map((path) => path.getAttribute('d')),
        ).toEqual(lines.map((line) => shapeOf({ ...plainLine(line), points: line.points }).line));
      }

      expect(all(file, boxOnMap('fg'))).toHaveLength(2);
      expect(all(lineOfBoxes, boxOnMap('fg'))).toEqual([]);
    },
  );
});

describe('a pick on the map with open boxes', () => {
  const LINE_PICKED: Picked = {
    kind: PickedKind.groups,
    line: found(layoutOf().lines[0]).link,
  };

  it.each([
    ['a card', CARD_PICKED],
    ['a file', FILE_PICKED],
    ['the box', BOX_PICKED],
    ['a line between boxes', LINE_PICKED],
    ['a line between two files', { kind: PickedKind.groups, line: lineIn('abch', 'ab').link }],
  ] satisfies [string, Picked][])('gives each part its look: %s', (_, picked) => {
    showOpenBoxes(OPEN);
    pickNow(picked);

    const onMap = pickOf(picked);

    for (const box of [placedIn('abch'), placedIn('dei')]) {
      const looks = onMap.looksOf(box.group);
      const drawn = found(all(group)[layoutOf().groups.indexOf(box)]);

      expect(shownLook(drawn)).toBe(lookInNames(looks.look));
      expect(all(openedFile, drawn).map(shownLook)).toEqual(
        box.files.map((each) => lookInNames(looks.lookOfFile(each.file))),
      );
      expect(all(cardInFile, drawn).map(shownLook)).toEqual(
        box.files.flatMap((each) =>
          each.file.cards.map((card) => lookInNames(looks.lookOfCard(card))),
        ),
      );
      expect(new Map(all(lineOfBoxes, drawn).map(shownLine))).toEqual(
        new Map(
          found(box.lines).map((line) => {
            const lineLook = looks.lookOfLine(line);

            return [
              shapeOf({ ...lineLook, points: line.points }).line,
              `${lineLook.strength} ${lineLookInNames(lineLook.look)}`,
            ];
          }),
        ),
      );
    }
  });

  it('has the glow behind the card, behind the whole file, or behind the box', () => {
    showOpenBoxes(OPEN);
    pickNow(CARD_PICKED);

    const { files } = placedIn('abch');
    const [first] = files;

    const only = (): HTMLElement => {
      expect(all(glow)).toHaveLength(1);

      return found(all(glow)[0]);
    };

    expect(only().closest(openedFile)).toBe(fileOnMap('a').closest(openedFile));
    expect(placeOf(only())).toEqual(boxAlone(found(first?.cards?.[0])));
    expect(only().dataset.around).toBe('card');

    pickNow(FILE_PICKED);

    expect(only().closest(openedFile)).toBeNull();
    expect(only().closest(group)).toBe(boxOnMap('abch'));
    expect(placeOf(only())).toEqual(boxAlone(found(first)));
    expect(only().dataset.around).toBe('box');

    pickNow(BOX_PICKED);

    expect(only().closest(group)).toBeNull();
    expect(placeOf(only())).toEqual(boxAlone(placedIn('abch')));
  });

  it('has the words of a line in the box where it is, from the corner of that box', () => {
    showOpenBoxes(OPEN);
    pickNow(CARD_PICKED);

    const [words, ...more] = pickOf(CARD_PICKED).looksOf(boxOf('abch')).words;
    const shown = all(wordsOnLine, boxOnMap('abch'));

    expect(more).toEqual([]);
    expect(shown.map(textOf)).toEqual(['1 uses it']);
    expect(shown.map(({ style }) => [parseFloat(style.left), parseFloat(style.top)])).toEqual([
      [words?.x, words?.y],
    ]);
    expect(all(wordsOnLine)).toHaveLength(1 + pickOf(CARD_PICKED).words.length);
  });

  it('has behind those words the ground of the box, and behind others that of the map', () => {
    showOpenBoxes(OPEN);
    pickNow(CARD_PICKED);

    const { container } = render(
      <style>
        {rulesOf('map/pick/line-label.module.css', labelStyles)}
        {rulesOf('map/boxes/group-box.module.css', boxStyles)}
      </style>,
    );
    const groundOf = (words: HTMLElement): string[] => styled(words, ['background']);

    expect(container.textContent).toContain('var(--lane)');

    for (const words of all(wordsOnLine)) {
      expect(groundOf(words)).toEqual([
        words.closest(group) === null ? 'var(--bg)' : 'var(--lane)',
      ]);
    }
  });

  it('marks each lit card with the end of a line', () => {
    showOpenBoxes(OPEN);
    pickNow(CARD_PICKED);

    const lit = all(cardInFile).filter(({ dataset }) => dataset.lit !== undefined);

    expect(lit.length).toBeGreaterThan(3);
    expect(lit.every((card) => all(lineEnd, card).length === 1)).toBe(true);
  });

  it('is on the file of the card once its box is closed', () => {
    showOpenBoxes(OPEN);
    pickNow(CARD_PICKED);
    openOnly();

    expect(shownLook(fileOnMap('a'))).toBe('isPicked');
    expect(all(glow)[0]?.dataset.around).toBe('card');
    expect(placeOf(found(all(glow)[0]))).toEqual(placeOf(fileOnMap('a'), EDGE));
  });
});

describe('the light on a pick with open boxes', () => {
  beforeEach(() => {
    readerWishes();
  });

  const running = (): AskedAnimation[] => asked.filter(({ wasStopped }) => !wasStopped);
  const inLines = (inside?: Element): (string | null)[] => [
    ...new Set(all('[data-light="lines"] path', inside).map((path) => path.getAttribute('d'))),
  ];

  it('is on the lines of the map and on those in the box, each where the line is drawn', () => {
    showOpenBoxes(OPEN);
    pickNow(CARD_PICKED);

    const inBox = boxOnMap('abch');
    const drawn = (inside: Element): (string | null)[] =>
      all(`${lineOfBoxes}[data-lit]:not([data-is-further="true"]) > path:first-child`, inside).map(
        (path) => path.getAttribute('d'),
      );

    expect(inLines(inBox)).toEqual(drawn(inBox));
    expect(inLines(inBox)).toHaveLength(1);
    expect(
      all('[data-light="lines"]')
        .filter((each) => each.closest(group) === null)
        .map((each) => new Set(all('path', each).map((path) => path.getAttribute('d'))).size),
    ).toEqual([2]);
    expect(all('[data-light="lines"]')).toHaveLength(2);
    expect(new Set(running().map(({ startTime }) => startTime)).size).toBe(1);
    expect(new Set(running().map(({ options }) => options.duration)).size).toBe(1);
  });

  it('is in the three parts of today on a map with closed boxes', () => {
    showOpenBoxes([]);
    pickNow(CARD_PICKED);

    expect(all(light).map(({ dataset }) => dataset.light)).toEqual(['lines', 'glow', 'frames']);
  });

  it('goes on when the panel closes and opens again', () => {
    showOpenBoxes(OPEN);
    press(cardOnMap('a/pick'));

    const before = running();

    expect(before.length).toBeGreaterThan(0);

    press(inPanel('Close'));
    press(screen.getByRole('button', { name: 'Code panel' }));

    expect(running()).toEqual(before);
  });
});

describe('the legend with open boxes', () => {
  const legend = (): HTMLElement => screen.getByRole('region', { name: 'What the marks mean' });
  const marks = (): string[] => within(legend()).getAllByRole('listitem').map(textOf);
  const COUNTS = 'The numbers on the lines count';

  it('explains the lines and the cards that a pick lights only inside its box', () => {
    showOpenBoxes(OPEN);
    pickNow({ kind: PickedKind.code, code: codeOf('i/lone') });

    expect(all(`${lineOfBoxes}[data-lit]`, boxOnMap('dei')).length).toBeGreaterThan(0);
    expect(textOf(legend())).toContain(COUNTS);
    expect(marks()).toContain('Uses it');

    openOnly();

    expect(textOf(legend())).not.toContain(COUNTS);
  });

  it('explains a picked line between two files', () => {
    showOpenBoxes(OPEN);
    pickNow({ kind: PickedKind.groups, line: lineIn('abch', 'ab').link });

    expect(marks()).toContain('The line that is picked');
    expect(marks()).toContain('The boxes, files and cards with the code of its links');
  });

  it('explains the look that only a card in an opened box has', () => {
    showOpenBoxes(OPEN);
    pickNow({ kind: PickedKind.code, code: codeOf('a/near') });

    expect(shownLook(cardOnMap('a/far'))).toBe('out');
    expect(shownLook(found(fileOnMap('a').closest<HTMLElement>(openedFile) ?? undefined))).toBe(
      'isAround',
    );
    expect(marks()).toContain('It uses');

    openOnly();

    expect(marks()).not.toContain('It uses');
  });

  it('has no rest for the lines in a picked box, which are as before', () => {
    const rest = 'The rest: no link with it was found';
    const small = reviewOf(
      packageOf({
        stories: [story(modified(codeAt('a/one')), fullStep(modified(codeAt('b/two')), 1))],
        edgeUses: linked('a/one > b/two'),
      }),
    );
    const [only, ...more] = small.groupedFiles.groups;

    showOpenBoxes(small.groupedFiles.groups, small);
    pickNow({ kind: PickedKind.group, group: found(only) });

    expect(more).toEqual([]);
    expect(all(`${layerOfLines}[data-strength="full"] ${lineOfBoxes}`)).toHaveLength(1);
    expect(marks()).toContain(
      'The arrowhead points at the box or file that is used. At a dot the line only starts',
    );
    expect(marks()).not.toContain(rest);
  });

  it('names cards where it explains the end of a line and the stripe', () => {
    showOpenBoxes(OPEN);
    press(cardOnMap('a/pick'));
    press(inPanel('Close'));

    expect(textOf(legend())).toContain('On a file or a card, a dot says that it uses the pick');

    press(cardOnMap('a/pick'));

    expect(marks().some((mark) => mark.endsWith('The file or card whose code is open'))).toBe(true);
  });

  it('says what an arrowhead points at', () => {
    const words = (end: string): string =>
      `The arrowhead points at the ${end} that is used. At a dot the line only starts`;

    showOpenBoxes(OPEN);

    expect(marks()).toContain(words('box or file'));

    openOnly();

    expect(marks()).toContain(words('box'));
  });

  it('says that links are not drawn inside a closed box only', () => {
    showOpenBoxes(OPEN);

    expect(textOf(legend())).toContain(
      'Links inside a closed box, and inside one file, aren’t drawn.',
    );

    openOnly();

    expect(textOf(legend())).toContain('Links inside a box, and inside one file, aren’t drawn.');
  });

  it('explains the lines that are only in an opened box', () => {
    const old = 'Links that only the old code had';

    showOpenBoxes(OPEN);

    expect(marks()).toContain(old);

    openOnly();

    expect(marks()).not.toContain(old);
  });
});

describe('a press in an opened box', () => {
  const shownPick = (): string => status();

  it('opens the code of a card, picks it, and moves nothing', () => {
    showOpenBoxes(OPEN);

    const before = viewNow();

    press(cardOnMap('a/near'));

    expect(textOf(within(panel()).getByRole('heading', { level: 2 }))).toContain('near');
    expect(screen.queryByRole('group', { name: /pieces of code in/u })).toBeNull();
    expect(shownLook(cardOnMap('a/near'))).toBe('isPicked');
    expect(shownPick()).toContain('near');
    expect(viewNow()).toEqual(before);
  });

  it('moves nothing either for a card that the edge of the map cuts off', () => {
    showOpenBoxes(OPEN);
    fireEvent.keyDown(movingMap(), { key: '0' });

    const box = placedIn('abch');
    const [ofFile] = box.files;
    const card = found(ofFile?.cards?.find(({ content }) => content.card === cardNamed('a/near')));

    const leftNow = (): number => {
      const { x, zoom } = viewNow();

      return x + (box.x + found(ofFile).x + card.x) * zoom;
    };

    for (let step = 0; step < 40 && leftNow() >= 0; step += 1) {
      fireEvent.keyDown(movingMap(), { key: 'ArrowRight' });
    }

    const before = viewNow();
    const left = leftNow();

    expect(left).toBeLessThan(0);
    expect(left + card.width * before.zoom).toBeGreaterThan(0);

    press(cardOnMap('a/near'));

    expect(viewNow()).toEqual(before);
  });

  it('does on the title of a file what the button of a closed one does', () => {
    showOpenBoxes(OPEN);

    const before = viewNow();

    press(fileOnMap('a'));

    expect(fileOnMap('a').matches(fileTitle)).toBe(true);
    expect(screen.getByRole('group', { name: /pieces of code in/u })).toBeDefined();
    expect(shownLook(found(fileOnMap('a').closest<HTMLElement>(openedFile) ?? undefined))).toBe(
      'isPicked',
    );
    expect(viewNow()).toEqual(before);
  });

  it('marks the card whose code is open, or its file once the box is closed', () => {
    const marked = (): Element[] => all('[aria-current="true"]');

    showOpenBoxes(OPEN);
    press(cardOnMap('a/near'));

    expect(marked()).toEqual([cardOnMap('a/near')]);

    pickNow(BOX_PICKED);

    expect(marked()).toEqual([cardOnMap('a/near')]);

    openOnly();

    expect(marked()).toEqual([fileOnMap('a')]);
  });
});

describe('the way back to an opened box', () => {
  /** As a browser has it for a focus that the page gives after a key. */
  const FOCUS_BY_KEY = ':focus-visible';

  beforeEach(() => {
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector) {
      return selector === FOCUS_BY_KEY
        ? this === document.activeElement
        : this.closest(selector) === this;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const close = (): void => {
    press(inPanel('Close'));
  };

  const escape = (): void => {
    act(() => {
      panel().focus();
    });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
  };

  it.each([
    ['its button', close],
    ['Escape', escape],
  ])('leads to the card after closing the panel by %s, at the same zoom', (_, leave) => {
    showOpenBoxes(OPEN);

    const { zoom } = viewNow();

    expect(zoom).toBeLessThan(READABLE_ZOOM);

    press(cardOnMap('a/near'));
    leave();

    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(cardOnMap('a/near'));
    expect(viewNow().zoom).toBe(zoom);
  });

  it('leads to a card without a change of the zoom, also after another box was opened', () => {
    showOpenBoxes([boxOf('abch')]);

    const { zoom } = viewNow();

    press(cardOnMap('a/near'));
    openOnly(...OPEN);
    close();

    expect(document.activeElement).toBe(cardOnMap('a/near'));
    expect(viewNow().zoom).toBe(zoom);
    expect(zoom).toBeLessThan(READABLE_ZOOM);
  });

  it('leads to the title of the file that was pressed', () => {
    showOpenBoxes(OPEN);

    const { zoom } = viewNow();

    press(fileOnMap('a'));
    close();

    expect(document.activeElement).toBe(fileOnMap('a'));
    expect(viewNow().zoom).toBe(zoom);
    expect(zoom).toBeLessThan(READABLE_ZOOM);
  });

  it('leads to that title also when the box was opened after the press', () => {
    showOpenBoxes([]);
    press(fileOnMap('a'));
    openOnly(...OPEN);
    press(tool('Zoom', 'Whole map'));

    const { zoom } = viewNow();

    close();

    expect(fileOnMap('a').matches(fileTitle)).toBe(true);
    expect(document.activeElement).toBe(fileOnMap('a'));
    expect(viewNow().zoom).toBe(zoom);
    expect(zoom).toBeLessThan(READABLE_ZOOM);
  });

  it('leads to the card once that is picked after the title of its file', () => {
    showOpenBoxes(OPEN);
    press(fileOnMap('a'));
    pickNow({ kind: PickedKind.code, code: codeOf('a/pick') });
    close();

    expect(document.activeElement).toBe(cardOnMap('a/pick'));
  });
});

describe('the place of the open code, which the map keeps in sight', () => {
  const placeWith = (picked: Picked): unknown =>
    spotOnMap(
      { ...REVIEW, groupedFiles: SOURCES.groupedFiles },
      { kind: MapKind.group, layout: layoutOf(), pick: pickOf(picked) },
      { story: 1, card: cardNamed('a/pick').node.id },
    );

  it('is none with a box or a file picked and no code open', () => {
    const map = (picked: Picked): ShownMap => ({
      kind: MapKind.group,
      layout: layoutOf(),
      pick: pickOf(picked),
    });

    expect(
      [BOX_PICKED, FILE_PICKED].map((each) => spotOnMap(REVIEW, map(each), undefined)),
    ).toEqual([undefined, undefined]);
  });

  it('is that of its card, and that of its file while that is picked', () => {
    expect(placeWith(CARD_PICKED)).toEqual(spotOfCard('a/pick'));
    expect(placeWith(BOX_PICKED)).toEqual(spotOfCard('a/pick'));
    expect(placeWith(FILE_PICKED)).toEqual({ group: boxOf('abch'), file: fileOf('a') });
  });
});

describe('the plain look', () => {
  it('is that of each part while nothing is picked', () => {
    showOpenBoxes(OPEN);

    expect(new Set([...all(openedFile), ...all(cardInFile)].map(shownLook))).toEqual(
      new Set([lookInNames(PLAIN)]),
    );
  });
});
