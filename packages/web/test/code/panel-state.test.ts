import { describe, expect, it } from 'vitest';
import {
  FIRST_PANEL_STATE,
  PanelLayout,
  closePanel,
  columnsIn,
  followCode,
  giveFocus,
  goBack,
  neighbours,
  nextPlace,
  openCode,
  openReadingOrder,
  openStep,
  pickedIn,
  showCircle,
  showColumns,
  showMore,
  toggleFull,
  type CodeGoal,
  type PanelState,
} from '../../src/code/panel-state.js';
import { Columns } from '../../src/code/table-rows.js';
import { PickedKind } from '../../src/model/paths.js';
import { reviewOf } from '../../src/model/review.js';
import type { Piece } from '../../src/model/stories.js';
import { fileOf, lines, run } from '../helpers/code-rows.js';
import { found } from '../helpers/found.js';
import { gapIn } from '../helpers/gap-mark.js';
import { linkAt, placeAt } from '../helpers/link-places.js';
import { fullStep, modified, packageOf, story, symbolAt } from '../helpers/review-package.js';

const { beside, closed, full } = PanelLayout;

const at = (name: string) => modified(symbolAt('src/pay.ts', name));

const { stories, groupedFiles } = reviewOf(
  packageOf({ stories: [story(at('pay'), fullStep(at('log'), 1)), story(at('send'))] }),
);
const pieces = stories.flatMap((found) => found.pieces);

function pieceNamed(name: string): Piece {
  const found = pieces.find(({ change }) => change.symbol.qualifiedName === name);

  if (found === undefined) {
    throw new Error(`no piece is named ${name}`);
  }

  return found;
}

function goalOf(name: string): CodeGoal {
  const piece = pieceNamed(name);

  return { code: { symbol: piece.change.symbol, place: piece.place, piece } };
}

const UNCHANGED: CodeGoal = {
  code: {
    symbol: symbolAt('src/between.ts', 'between'),
    place: { filePath: 'src/between.ts', line: 3, isOldCode: false },
  },
};

const PAY = openCode(FIRST_PANEL_STATE, goalOf('pay'), beside);

function namesIn({ trail }: PanelState): string[] {
  return trail.map(({ code }) => code.symbol.qualifiedName);
}

describe('the code panel', () => {
  it('is closed at first', () => {
    expect(FIRST_PANEL_STATE.layout).toBe(closed);
    expect(openStep(FIRST_PANEL_STATE)).toBeUndefined();
  });

  it('opens a piece of code beside the map, at a place in it and with its card', () => {
    const goal = {
      ...goalOf('pay'),
      spot: gapIn({ row: 0 }).spot,
      card: { story: 1, card: '1-0' },
    };
    const state = openCode(FIRST_PANEL_STATE, goal, beside);

    expect(state.layout).toBe(beside);
    expect(openStep(state)).toMatchObject({ ...goal, shown: new Map() });
  });

  it('starts a new way with code that is picked by itself, in the layout it has', () => {
    const followed = followCode(PAY, goalOf('log'));

    expect(namesIn(openCode(followed, goalOf('send')))).toEqual(['send']);
    expect(openCode(followed, goalOf('send')).layout).toBe(beside);
    expect(openCode(toggleFull(followed), goalOf('send')).layout).toBe(full);
    expect(openCode(toggleFull(followed), goalOf('send'), beside).layout).toBe(beside);
  });

  it('goes back one step at a time along the uses that were followed', () => {
    const followed = followCode(followCode(PAY, goalOf('log')), goalOf('send'));

    expect(namesIn(followed)).toEqual(['pay', 'log', 'send']);
    expect(namesIn(goBack(followed))).toEqual(['pay', 'log']);
    expect(namesIn(goBack(goBack(followed)))).toEqual(['pay']);
  });

  it('shows the reading order in the layout it has, or beside the map when it was closed', () => {
    const state = openReadingOrder(followCode(toggleFull(PAY), goalOf('log')));

    expect(state.trail).toEqual([]);
    expect(state.layout).toBe(full);
    expect(openReadingOrder(FIRST_PANEL_STATE).layout).toBe(beside);
  });

  it('has nothing open once it is closed', () => {
    const state = closePanel(toggleFull(PAY));

    expect(state.layout).toBe(closed);
    expect(openStep(state)).toBeUndefined();
  });
});

describe('the layout of the code', () => {
  it('goes to full screen and back, with the same code', () => {
    expect(toggleFull(PAY).layout).toBe(full);
    expect(toggleFull(PAY).trail).toBe(PAY.trail);
    expect(toggleFull(toggleFull(PAY)).layout).toBe(beside);
  });

  it('is one column at first, and side by side in full screen', () => {
    expect(columnsIn(PAY)).toBe(Columns.one);
    expect(columnsIn(toggleFull(PAY))).toBe(Columns.two);
  });

  it('keeps what was picked beside the map and in full screen, each by itself', () => {
    const besideInTwo = showColumns(PAY, Columns.two);
    const fullInOne = showColumns(toggleFull(besideInTwo), Columns.one);
    const later = openCode(closePanel(fullInOne), goalOf('send'), beside);

    expect(columnsIn(fullInOne)).toBe(Columns.one);
    expect(columnsIn(later)).toBe(Columns.two);
    expect(columnsIn(toggleFull(later))).toBe(Columns.one);
  });
});

describe('the rows that were opened', () => {
  const [file, other] = [fileOf(...lines(9)), fileOf(...lines(9))];
  const rows = [{ first: 0, last: 5 }];

  it('are kept for each file of the open code, also on the way back to it', () => {
    const state = showMore(showMore(PAY, file, rows), other, [{ first: 1, last: 1 }]);
    const back = goBack(followCode(state, goalOf('log')));

    expect(openStep(followCode(state, goalOf('log')))?.shown.size).toBe(0);
    expect(openStep(goBack(showMore(followCode(PAY, goalOf('log')), file, rows)))).toEqual(
      openStep(PAY),
    );
    expect([...(openStep(back)?.shown ?? [])]).toEqual([
      [file, rows],
      [other, [{ first: 1, last: 1 }]],
    ]);
  });

  it('are forgotten when only the code itself is shown again', () => {
    const state = showMore(showMore(showMore(PAY, file, rows), other, rows), file);

    expect([...(openStep(state)?.shown.keys() ?? [])]).toEqual([other]);
  });
});

describe('the focus', () => {
  const settled = giveFocus(PAY);

  it('is due to whatever the panel shows next, until it is given', () => {
    const followed = followCode(settled, goalOf('log'));

    expect(FIRST_PANEL_STATE.isFocusDue).toBe(false);
    expect(settled).toEqual({ ...PAY, isFocusDue: false });
    expect(
      [PAY, followed, goBack(giveFocus(followed)), openReadingOrder(settled)].map(
        ({ isFocusDue }) => isFocusDue,
      ),
    ).toEqual([true, true, true, true]);
  });

  it('stays where it is when only the look changes', () => {
    const changed = [
      toggleFull(settled),
      showColumns(settled, Columns.two),
      showMore(settled, fileOf(...lines(1)), []),
    ];

    expect(changed.map(({ isFocusDue }) => isFocusDue)).toEqual([false, false, false]);
  });

  it('is due to the button for the panel when code without a card is closed', () => {
    const withCard = openCode(settled, { ...goalOf('pay'), card: { story: 1, card: '1-0' } });

    expect(closePanel(settled).isFocusDue).toBe(true);
    expect(closePanel(openReadingOrder(settled)).isFocusDue).toBe(true);
    expect(closePanel(withCard).isFocusDue).toBe(false);
  });
});

describe('a link that is open', () => {
  const [first, second, third] = [2, 3, 5].map((line) => placeAt([line, 0], [line, 4]));
  const link = linkAt(...[first, second, third].flatMap((place) => place ?? []));
  const goal = { ...goalOf('pay'), link, ...(first === undefined ? {} : { spot: first.spot }) };
  const settled = giveFocus(openCode(FIRST_PANEL_STATE, goal));
  const lineIn = (state: PanelState): number | undefined => openStep(state)?.spot?.start.line;

  it('goes to its other places in turn, and round after the last one', () => {
    const on = nextPlace(settled, 1);
    const last = nextPlace(on, 1);

    expect([settled, on, last, nextPlace(last, 1)].map(lineIn)).toEqual([2, 3, 5, 2]);
    expect([settled, last].map((state) => lineIn(nextPlace(state, -1)))).toEqual([5, 3]);
  });

  it('stays the same step, whose place on the screen is a new one, and keeps the focus where it is', () => {
    const followed = followCode(settled, goal);
    const state = nextPlace(followed, 1);
    const [before, after] = [openStep(followed), openStep(state)];

    expect(state.trail).toHaveLength(2);
    expect(state.trail[0]).toBe(settled.trail[0]);
    expect(after?.placeRef).not.toBe(before?.placeRef);
    expect(after?.placeRef.current).toBeUndefined();
    expect(nextPlace(settled, 1).isFocusDue).toBe(false);
  });

  it('keeps its place and the rows that were opened, for the way back', () => {
    const file = fileOf(...lines(4));
    const opened = nextPlace(showMore(settled, file, [run(0, 1)]), 1);
    const back = goBack(followCode(opened, goalOf('log')));

    expect(openStep(back)).toBe(openStep(opened));
    expect(lineIn(back)).toBe(3);
    expect(openStep(back)?.shown.get(file)).toEqual([run(0, 1)]);
  });

  it('has nowhere to go without a place, and neither has code by itself', () => {
    const { spot: _spot, ...withoutPlace } = { ...goal, link: linkAt() };
    const states = [openCode(FIRST_PANEL_STATE, withoutPlace), PAY];

    expect(states.map((state) => nextPlace(state, 1))).toEqual(states);
  });

  it('is what stands out on the map, instead of its code', () => {
    expect(pickedIn(goal)).toEqual({ kind: PickedKind.link, from: link.from, to: link.to });
    expect(pickedIn(goalOf('pay'))).toEqual({
      kind: PickedKind.code,
      code: goalOf('pay').code,
    });
  });
});

describe('the pieces before and after', () => {
  const [pay, log, send] = ['pay', 'log', 'send'].map(pieceNamed);

  it('are those of the reading order, across stories', () => {
    expect(neighbours(stories, PAY)).toEqual({ next: log });
    expect(neighbours(stories, openCode(PAY, goalOf('log')))).toEqual({
      previous: pay,
      next: send,
    });
    expect(neighbours(stories, openCode(PAY, goalOf('send')))).toEqual({ previous: log });
  });

  it('are those of the last changed piece while unchanged code is open', () => {
    const followed = followCode(openCode(PAY, goalOf('log')), UNCHANGED);

    expect(neighbours(stories, followed)).toEqual({ previous: pay, next: send });
    expect(neighbours(stories, openCode(followed, UNCHANGED))).toEqual({
      previous: pay,
      next: send,
    });
    expect(neighbours(stories, openCode(FIRST_PANEL_STATE, UNCHANGED))).toEqual({ next: pay });
  });

  it('are those of the open piece after going back to it', () => {
    expect(neighbours(stories, goBack(followCode(PAY, goalOf('send'))))).toEqual({ next: log });
  });
});

describe('a circle that is open', () => {
  const [pay, log] = [goalOf('pay').code, goalOf('log').code];
  const [circle, other] = [
    [pay, log, pay],
    [pay, pay],
  ];
  const opened = giveFocus(openCode(FIRST_PANEL_STATE, { code: pay, circle }));

  it('is what stands out on the map, instead of the code where it closes', () => {
    expect(pickedIn({ code: pay, circle })).toEqual({ kind: PickedKind.circle, circle });
  });

  it('gives way to another one in the same step, and the focus stays where it is', () => {
    const state = showCircle(opened, other);

    expect(state.trail).toHaveLength(1);
    expect(openStep(state)?.circle).toBe(other);
    expect(openStep(state)?.placeRef).not.toBe(openStep(opened)?.placeRef);
    expect(state.isFocusDue).toBe(false);
  });

  it('is there again on the way back from its code', () => {
    const back = goBack(followCode(showCircle(opened, other), goalOf('log')));

    expect(openStep(back)?.circle).toBe(other);
  });

  it('counts as a visit to the piece where it closes', () => {
    expect(neighbours(stories, opened).next).toBe(pieceNamed('log'));
  });
});

describe('a file that is open', () => {
  const file = found(groupedFiles.groups[0]?.files[0]);
  const first = { ...goalOf('pay'), file };
  const other = { ...goalOf('log'), file };

  it('is known for as long as a piece is open that was opened with it, or from it', () => {
    const state = openCode(openCode(FIRST_PANEL_STATE, first, beside), other);

    expect(openStep(state)?.file).toBe(file);
    expect(namesIn(state)).toEqual(['log']);
    expect(openStep(followCode(state, goalOf('send')))?.file).toBeUndefined();
    expect(openStep(openCode(state, goalOf('send')))?.file).toBeUndefined();
  });

  it('is there again on the way back, with the piece picked', () => {
    const back = found(
      openStep(goBack(followCode(openCode(FIRST_PANEL_STATE, first), goalOf('send')))),
    );

    expect(back.file).toBe(file);
    expect(pickedIn(back)).toEqual({ kind: PickedKind.code, code: first.code });
  });
});
