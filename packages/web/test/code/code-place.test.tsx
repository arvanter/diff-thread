import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPOT_ID, keepPlace, type CodePlace } from '../../src/code/code-place.js';
import { ReadingOrder } from '../../src/code/reading-order.js';
import { reviewOf } from '../../src/model/review.js';
import { NOTHING_REVIEWED } from '../../src/model/reviewed.js';
import { bigChange } from '../helpers/big-change.js';

const EDGE = 100;
const LOW = 200;
const NOTES = 60;
const LISTS = 400;

/** A row without a line is a label. */
interface Row {
  old?: number;
  now?: number;
  height?: number;
  isSpot?: boolean;
}

/** Lines of 20 pixels that both sides have. */
function lines(from: number, to: number, height = 20): Row[] {
  return Array.from({ length: to - from + 1 }, (_, index) => ({
    old: from + index,
    now: from + index,
    height,
  }));
}

const Table = ({ rows }: { rows: readonly Row[] }): JSX.Element => (
  <table className="code-table">
    <tbody>
      {rows.map(({ old, now, height = 20, isSpot = false }, index) => (
        <tr
          key={index}
          id={isSpot ? SPOT_ID : undefined}
          data-old={old}
          data-now={now}
          data-height={height}
        />
      ))}
    </tbody>
  </table>
);

interface PanelProps {
  files: readonly (readonly Row[])[];
  /** The height of what comes after the code. */
  after?: number;
  /** The heights that a browser takes the parts of a long file to have, until it draws them. */
  guesses?: readonly (number | undefined)[];
}

/** The panel as the page draws it, with a height on all that has one. */
const Panel = ({ files, after = LISTS, guesses = [] }: PanelProps): JSX.Element => (
  <div data-testid="box" style={{ overflowY: 'auto' }}>
    <div data-testid="content">
      <p data-height={NOTES} />
      {files.map((rows, file) => (
        <section key={file} className="file-view">
          {rows.length > 50 ? (
            [rows.slice(0, 50), rows.slice(50)].map((part, index) => (
              <div key={index} className="part-of-code" data-guess={guesses[index]}>
                <Table rows={part} />
              </div>
            ))
          ) : (
            <Table rows={rows} />
          )}
        </section>
      ))}
      <p data-height={after} />
    </div>
  </div>
);

const box = (): HTMLElement => screen.getByTestId('box');
const content = (): HTMLElement => screen.getByTestId('content');

function heightOf(element: Element): number {
  return Number(element.getAttribute('data-height') ?? 0);
}

/** Of what is counted, as it is for `viewer`: what is in a part that isn't drawn knows its lines. */
function heightWhere(isCounted: (element: Element) => boolean, viewer?: Element): number {
  const isGuessed = (part: Element | null): part is Element =>
    part !== null && (viewer === undefined || viewer === part || !part.contains(viewer));

  return [...content().querySelectorAll('[data-height], [data-guess]')]
    .filter((element) => isCounted(element))
    .map((element) => {
      const part = element.closest('[data-guess]');

      if (element === part) {
        return isGuessed(part) ? Number(part.getAttribute('data-guess')) : 0;
      }

      return isGuessed(part) ? 0 : heightOf(element);
    })
    .reduce((sum, height) => sum + height, 0);
}

let sizeChanged: () => void;
let isObserving: boolean;
let boxHeight: number;
let scrolled: number;

/** jsdom knows no layout: all that has a height stands below what comes before it in the box. */
beforeEach(() => {
  scrolled = 0;
  isObserving = false;
  boxHeight = LOW;

  const allHeights = (): number => heightWhere(() => true);
  const lastTop = (): number => Math.max(0, allHeights() - boxHeight);

  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => boxHeight);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(allHeights);
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(() =>
    Math.min(scrolled, lastTop()),
  );
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation((top) => {
    scrolled = Math.min(Math.max(0, top), lastTop());
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const before = heightWhere(
      (other) => (this.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_PRECEDING) !== 0,
      this,
    );
    const height = heightWhere((other) => this.contains(other), this);

    return this === box()
      ? new DOMRect(0, EDGE, 300, boxHeight)
      : new DOMRect(0, EDGE - box().scrollTop + before, 300, height);
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        sizeChanged = callback;
      }

      observe = (): void => {
        isObserving = true;
      };

      disconnect = (): void => {
        isObserving = false;
      };
    },
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const placeRef: { current: CodePlace | undefined } = { current: undefined };

/** As a browser does it: the event comes after each change of what is at the top. */
function scrollTo(top: number): void {
  box().scrollTop = top;
  fireEvent.scroll(box());
}

type Change = (next: PanelProps['files'], meanwhile?: () => void) => void;

function show(files: PanelProps['files'], after = LISTS): Change {
  placeRef.current = undefined;

  const { rerender } = render(<Panel files={files} after={after} />);

  keepPlace(content(), placeRef);
  fireEvent.scroll(box());

  return (next, meanwhile) => {
    const { scrollTop } = box();

    rerender(<Panel files={next} after={after} />);
    meanwhile?.();

    if (box().scrollTop !== scrollTop) {
      fireEvent.scroll(box());
    }

    sizeChanged();
    fireEvent.scroll(box());
  };
}

/** How far a line starts below the top edge of the box. */
function belowEdge(row: number): number {
  const line = content().querySelector(`[data-now="${String(row)}"]`);

  return (line?.getBoundingClientRect().top ?? NaN) - EDGE;
}

describe('the reading order', () => {
  it('keeps the piece at the edge when the names above it take more lines', () => {
    placeRef.current = undefined;
    render(
      <div data-testid="box" style={{ overflowY: 'auto' }}>
        <div data-testid="content">
          <ReadingOrder
            stories={reviewOf(bigChange(4)).stories}
            reviewed={NOTHING_REVIEWED}
            onOpen={vi.fn()}
          />
          <p data-height={LISTS} />
        </div>
      </div>,
    );

    const pieces = [...content().querySelectorAll<HTMLElement>('li')];
    const [atEdge] = pieces.slice(-10);

    const setHeights = (height: number): void => {
      for (const piece of pieces) {
        piece.dataset.height = String(height);
      }
    };

    const top = (): number => (atEdge?.getBoundingClientRect().top ?? NaN) - EDGE;

    setHeights(40);
    keepPlace(content(), placeRef);
    scrollTo((pieces.length - 10) * 40 + 8);

    expect(top()).toBe(-8);

    setHeights(60);
    sizeChanged();

    expect(top()).toBe(-8);
  });
});

describe('where code starts', () => {
  it('is at the top, whatever was in the box before', () => {
    scrolled = 500;
    show([lines(0, 99)]);

    expect(box().scrollTop).toBe(0);
    expect(placeRef.current).toEqual({ distance: 0 });
  });

  it('is at the gap or line it was opened for, a third down', () => {
    show([lines(0, 99).map((line) => ({ ...line, isSpot: line.now === 70 }))]);

    expect(Math.round(belowEdge(70))).toBe(Math.round(LOW / 3));
  });

  describe('for a gap or line in long code, of which the browser guesses the height at first', () => {
    const opened = (row: number): Row[] =>
      lines(0, 99).map((line) => ({ ...line, isSpot: line.now === row }));

    /** Returns how to give the code its own height, as when the browser draws it. */
    function showGuessed(row: number, guesses: PanelProps['guesses'] = []): () => void {
      placeRef.current = undefined;

      const { rerender } = render(<Panel files={[opened(row)]} guesses={guesses} />);

      keepPlace(content(), placeRef);
      fireEvent.scroll(box());

      return () => {
        rerender(<Panel files={[opened(row)]} />);
        sizeChanged();
        fireEvent.scroll(box());
      };
    }

    it.each([
      { guess: 'too low for its own part', row: 90, guesses: [undefined, 300] },
      { guess: 'too high for its own part', row: 90, guesses: [undefined, 3_000] },
      { guess: 'too low for the part above it', row: 52, guesses: [300, undefined] },
      { guess: 'too high for the part above it', row: 52, guesses: [3_000, undefined] },
      { guess: 'too low for both', row: 52, guesses: [300, 30] },
    ])('is a third down once that is drawn: $guess', ({ row, guesses }) => {
      const draw = showGuessed(row, guesses);

      draw();

      expect(Math.round(belowEdge(row))).toBe(Math.round(LOW / 3));
    });

    it.each([
      { undrawn: 'below what is in sight', row: 10, guesses: [undefined, 3_000], edge: 6 },
      { undrawn: 'above what is in sight', row: 90, guesses: [300, undefined], edge: 86 },
      { undrawn: 'nowhere to the pixel', row: 90, guesses: [undefined, 1_000.4], edge: 86 },
    ])('is known at once when code is only guessed $undrawn', ({ row, guesses, edge }) => {
      showGuessed(row, guesses);

      expect(Math.round(belowEdge(row))).toBe(Math.round(LOW / 3));
      expect(placeRef.current).toMatchObject({ file: 0, row: edge });
    });

    it('has the part in sight that the browser then draws', () => {
      showGuessed(90, [undefined, 300]);

      const [, part] = content().querySelectorAll('.part-of-code');
      const { top, bottom } = part?.getBoundingClientRect() ?? new DOMRect();

      expect(top).toBeLessThan(EDGE + LOW);
      expect(bottom).toBeGreaterThan(EDGE);
    });

    it('is where the reviewer scrolls to before it is drawn', () => {
      const draw = showGuessed(90, [undefined, 300]);

      scrollTo(NOTES + 20 * 20 + 5);
      draw();

      expect(belowEdge(20)).toBe(-5);
    });

    it('keeps what is at the edge from then on, and not the line it was opened for', () => {
      const draw = showGuessed(90, [undefined, 300]);

      draw();

      const before = belowEdge(87);

      cleanup();
      render(<Panel files={[opened(90).filter(({ now }) => now !== 89)]} />);
      keepPlace(content(), placeRef);

      expect(belowEdge(87)).toBe(before);
      expect(Math.round(belowEdge(90))).toBe(Math.round(LOW / 3) - 20);
    });
  });
});

describe('the place in the panel', () => {
  const label = {};
  const files = [
    [label, ...lines(0, 59), label, label, ...lines(80, 99)],
    [label, ...lines(0, 9)],
  ];
  const secondFile = NOTES + files.flat().length * 20 - 11 * 20;

  it.each([
    { edge: 'in what comes before the code', top: 30, place: { distance: 30 } },
    { edge: 'in the first label', top: NOTES + 5, place: { distance: NOTES + 5 } },
    {
      edge: 'in a line',
      top: NOTES + 20 + 7 * 20 + 5,
      place: { file: 0, row: 7, distance: 5 },
    },
    {
      edge: 'where a line starts',
      top: NOTES + 20 + 55 * 20,
      place: { file: 0, row: 55, distance: 0 },
    },
    {
      edge: 'in a label after a line',
      top: NOTES + 20 + 61 * 20 + 5,
      place: { file: 0, row: 59, distance: 45 },
    },
    {
      edge: 'in the first label of another file',
      top: secondFile + 5,
      place: { file: 0, distance: 5 },
    },
    {
      edge: 'in a line of another file',
      top: secondFile + 20 + 25,
      place: { file: 1, row: 1, distance: 5 },
    },
    {
      edge: 'in what comes after the code',
      top: secondFile + 11 * 20 + 100,
      place: { file: 1, distance: 100 },
    },
  ])('is what is at the edge, and how far that is above it: $edge', ({ top, place }) => {
    show(files);
    scrollTo(top);

    expect(placeRef.current).toEqual(place);
  });

  it('is there again when the code comes back', () => {
    show([lines(0, 99)]);
    scrollTo(1_005);

    const place = placeRef.current;
    const before = belowEdge(60);

    cleanup();
    scrolled = 0;
    render(<Panel files={[lines(0, 99, 30)]} />);
    keepPlace(content(), placeRef);

    expect(belowEdge(47)).toBe(-5);
    expect(before).toBe(255);
    expect(placeRef.current).toEqual(place);
  });
});

describe('what keeps its place on the screen', () => {
  it('is the line at the edge when the lines above it get higher or lower', () => {
    const change = show([lines(0, 99)]);

    scrollTo(1_005);

    for (const height of [60, 25, 20]) {
      change([lines(0, 99, height)]);

      expect(belowEdge(47)).toBe(-5);
    }
  });

  it('is the line at the edge when lines open above it, and all above it when they open below', () => {
    const change = show([[{}, ...lines(30, 99)]]);

    scrollTo(1_005);
    change([lines(0, 99)]);

    expect(belowEdge(76)).toBe(-5);

    const { scrollTop } = box();

    change([lines(0, 200)]);

    expect(box().scrollTop).toBe(scrollTop);
  });

  it('is what comes before the code as long as no line is above the edge', () => {
    const change = show([[{}, ...lines(30, 99)]]);

    scrollTo(NOTES + 5);
    change([lines(0, 99)]);

    expect(box().scrollTop).toBe(NOTES + 5);
  });

  it.each([
    { line: 'a new one', row: { now: 41 }, pair: { old: 38, now: 41 } },
    { line: 'an old one', row: { old: 38 }, pair: { old: 38, now: 41 } },
  ])('is the same line with the sides next to each other: $line', ({ row, pair }) => {
    const [before, after] = [lines(0, 35), lines(50, 99)];
    const change = show([[...before, row, ...after]]);

    scrollTo(NOTES + 36 * 20 + 5);
    change([[...lines(0, 35, 40), pair, ...after]]);

    expect(belowEdge(41)).toBe(-5);
  });

  it('is all of two lines next to each other when they come below each other', () => {
    const [before, after] = [lines(0, 35), lines(50, 99)];
    const change = show([[...before, { old: 38, now: 41 }, ...after]]);

    scrollTo(NOTES + 36 * 20 + 5);
    change([[...before, { old: 38 }, { now: 41 }, ...after]]);

    expect(belowEdge(41)).toBe(15);
  });

  it('is the new one of two lines when the old one comes too far above it', () => {
    const [before, after] = [lines(0, 35), lines(80, 99)];
    const removed = Array.from({ length: 30 }, (_, index) => ({ old: 39 + index }));
    const change = show([[...before, { old: 38, now: 70 }, ...removed, ...after]]);

    scrollTo(NOTES + 36 * 20 + 5);
    change([[...before, { old: 38 }, ...removed, { now: 70 }, ...after]]);

    expect(belowEdge(70)).toBe(-5);
  });

  it('is what comes after the code while that is at the edge', () => {
    const change = show([lines(0, 99), lines(0, 9)]);
    const end = NOTES + 110 * 20;

    scrollTo(end + 30);

    for (const height of [60, 5]) {
      change([lines(0, 99, height), lines(0, 9)]);

      expect(box().scrollTop).toBe(NOTES + 100 * height + 10 * 20 + 30);
    }
  });

  it('is the same line again after a size in which it could not be at the edge', () => {
    const change = show([lines(0, 99)], 100);

    scrollTo(1_905);

    expect(belowEdge(92)).toBe(-5);

    change([lines(0, 99, 5)]);

    expect(belowEdge(92)).toBe(60);

    change([lines(0, 99)]);

    expect(belowEdge(92)).toBe(-5);
  });

  it('is the same line after two changes in one moment', () => {
    const change = show([lines(0, 99)], 100);

    scrollTo(1_905);
    change([lines(0, 99, 60)], () => {
      sizeChanged();
      change([lines(0, 99, 30)]);
    });
    change([lines(0, 99)]);

    expect(belowEdge(92)).toBe(-5);
  });

  it.each([{ height: 30 }, { height: 15 }])(
    'is where the reviewer scrolls to in the moment that lines get $height pixels high',
    ({ height }) => {
      const change = show([lines(0, 99)]);

      scrollTo(1_005);
      change([lines(0, 99, height)], () => {
        box().scrollTop = NOTES + 60 * height + 5;
      });
      change([lines(0, 99)]);

      expect(belowEdge(60)).toBe(-5);
    },
  );

  it('is the top again after the reviewer went back there', () => {
    const change = show([lines(0, 99)]);

    scrollTo(1_005);
    scrollTo(0);
    change([lines(0, 99, 30)]);

    expect(box().scrollTop).toBe(0);
  });

  it('is what the reviewer scrolls to at the very end, also after the box got higher', () => {
    const change = show([lines(0, 99)], 100);

    scrollTo(1_905);
    boxHeight = 300;
    fireEvent.scroll(box());
    scrollTo(1_000);
    scrollTo(10_000);
    change([lines(0, 99, 40)]);

    expect(belowEdge(90)).toBe(0);
  });

  it('is nothing in particular when the line is no longer there', () => {
    const change = show([lines(0, 99)]);

    scrollTo(1_005);
    change([lines(0, 20)]);

    expect(box().scrollTop).toBe(NOTES + 21 * 20 + LISTS - LOW);
  });
});

it('is no longer followed once that is stopped', () => {
  render(<Panel files={[lines(0, 99)]} />);
  placeRef.current = undefined;

  const stop = keepPlace(content(), placeRef);

  expect(isObserving).toBe(true);

  stop();
  scrollTo(1_005);

  expect(isObserving).toBe(false);
  expect(placeRef.current).toEqual({ distance: 0 });
});
