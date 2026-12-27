import type { RefObject } from 'react';

/** The id of the gap, or else the line, that the code was opened for. */
export const SPOT_ID = 'opened-spot';

/** What is at the top edge of the box that scrolls. */
export interface CodePlace {
  /** The number of the file that has the line or ends above the edge; absent before the first line. */
  file?: number;
  /** Its last line that starts at or above the edge, by its row; absent after the end of the file. */
  row?: number;
  /** The row of the new line, where that stands next to the old line of `row`. */
  newRow?: number;
  /** In pixels: how far above the edge that line starts, or the file ends, or else all there is. */
  distance: number;
}

/** In a list, such as the reading order, its parts count as files and their entries as lines. */
const FILES = '.file-view, .part-of-list';
/** Long code is in several, and the browser leaves out what is in those that are out of sight. */
const PARTS_OF_LONG_CODE = '.part-of-code';
const PARTS = `${PARTS_OF_LONG_CODE}, .file-view > .code-table, .part-of-list > ol`;
const LINES = '[data-old], [data-now]';

function allIn(element: Element, selector: string): HTMLElement[] {
  return [...element.querySelectorAll<HTMLElement>(selector)];
}

/** By the index of a row in the file. */
export function lineOfRow(row: number, element: Element | null): HTMLElement | null {
  const index = String(row);

  return (
    element?.querySelector<HTMLElement>(`[data-now="${index}"], [data-old="${index}"]`) ?? null
  );
}

function topOf(element: Element): number {
  return element.getBoundingClientRect().top;
}

function bottomOf(element: Element): number {
  return element.getBoundingClientRect().bottom;
}

function heightOf(element: Element): number {
  return element.getBoundingClientRect().height;
}

/** Those of the elements, which stand below one another, that start at or above the edge. */
function startedAbove(elements: readonly HTMLElement[], edge: number): HTMLElement[] {
  let [from, to] = [0, elements.length];

  while (from < to) {
    const middle = Math.floor((from + to) / 2);
    const element = elements[middle];

    if (element !== undefined && topOf(element) <= edge) {
      from = middle + 1;
    } else {
      to = middle;
    }
  }

  return elements.slice(0, from);
}

function lineAtEdge(file: HTMLElement, edge: number): HTMLElement | undefined {
  for (const part of startedAbove(allIn(file, PARTS), edge).reverse()) {
    const line = startedAbove(allIn(part, LINES), edge).at(-1);

    if (line !== undefined) {
      return line;
    }
  }

  return undefined;
}

function placeIn(box: HTMLElement): CodePlace {
  const edge = topOf(box);
  const files = startedAbove(allIn(box, FILES), edge);

  for (const [index, section] of [...files.entries()].reverse()) {
    if (bottomOf(section) <= edge) {
      return { file: index, distance: edge - bottomOf(section) };
    }

    const line = lineAtEdge(section, edge);

    if (line !== undefined) {
      const { old, now } = line.dataset;

      return {
        file: index,
        row: Number(old ?? now),
        ...(old === undefined || now === undefined || old === now ? {} : { newRow: Number(now) }),
        distance: edge - topOf(line),
      };
    }
  }

  return { distance: box.scrollTop };
}

/**
 * How far a line is from the top of the page. When it is out of sight, its part can still have the
 * height it had before, and end above the line: then it is that end, which brings the part into
 * sight, where it gets the right height.
 */
function lineStart(line: Element): number {
  const part = line.closest(PARTS) ?? line;

  return Math.min(topOf(line), bottomOf(part) - 1);
}

/** Of two lines that stood next to each other the old one, unless the new one is a box below it. */
function lineIn(
  section: Element,
  { row, newRow = row }: CodePlace,
  boxHeight: number,
): Element | null {
  const [line = null, newLine = null] = [row, newRow].map((index) =>
    index === undefined ? null : lineOfRow(index, section),
  );

  return line && newLine && topOf(newLine) - topOf(line) >= boxHeight ? newLine : line;
}

function goTo(box: HTMLElement, place: CodePlace): void {
  const { file = -1, row, distance } = place;
  const section = allIn(box, FILES)[file];

  if (section === undefined) {
    box.scrollTop = distance;

    return;
  }

  const line = lineIn(section, place, heightOf(box));

  if (row === undefined) {
    box.scrollTop += bottomOf(section) + distance - topOf(box);
  } else if (line !== null) {
    box.scrollTop += lineStart(line) + distance - topOf(box);
  }
}

/** The start of what is in the box, or else the place it was opened for with a third above it. */
function goToStart(box: HTMLElement): void {
  const spot = box.querySelector(`#${SPOT_ID}`);

  box.scrollTop = 0;

  if (spot !== null) {
    box.scrollTop = lineStart(spot) - topOf(box) - box.clientHeight / 3;
  }
}

/** Whether all code in sight has the height of its lines, and not an estimated one. */
function isDrawn(box: HTMLElement): boolean {
  return allIn(box, PARTS_OF_LONG_CODE)
    .filter((part) => bottomOf(part) > topOf(box) && topOf(part) < bottomOf(box))
    .every((part) =>
      [...part.children].every((table) => Math.abs(heightOf(table) - heightOf(part)) < 1),
    );
}

/** The greatest number of pixels that can be above the edge. */
function endOf(box: HTMLElement): number {
  return box.scrollHeight - box.clientHeight;
}

/** The box that scrolls: in a low window all but the list of a file, and otherwise the part below the title. */
export function boxAround(content: HTMLElement): HTMLElement {
  let box = content;

  while (box.parentElement !== null && getComputedStyle(box).overflowY !== 'auto') {
    box = box.parentElement;
  }

  return box;
}

/**
 * Keeps what is read in `content` where it is on the screen, whatever changes in size, and
 * remembers it in the ref for when it is drawn again. Returns how to stop.
 */
export function keepPlace(
  content: HTMLElement,
  placeRef: RefObject<CodePlace | undefined>,
): () => void {
  let ownTop: number | undefined;
  let end = 0;

  const putBack = (): void => {
    const box = boxAround(content);

    if (placeRef.current === undefined) {
      goToStart(box);
      placeRef.current = isDrawn(box) ? placeIn(box) : undefined;
    } else {
      goTo(box, placeRef.current);
    }

    ownTop = box.scrollTop;
    end = endOf(box);
  };

  /** Not when it is the browser that scrolls, since less than before can be above the edge. */
  const remember = ({ target }: Event): void => {
    const box = boxAround(content);
    const isCutOff = endOf(box) < end && box.scrollTop >= endOf(box) - 1;

    if (target === box && box.scrollTop !== ownTop && !isCutOff) {
      ownTop = undefined;
      placeRef.current = placeIn(box);
    }

    end = endOf(box);
  };

  const observer = new ResizeObserver(putBack);

  putBack();
  observer.observe(content);

  if (content.parentElement !== null) {
    observer.observe(content.parentElement);
  }

  document.addEventListener('scroll', remember, { capture: true, passive: true });

  return () => {
    observer.disconnect();
    document.removeEventListener('scroll', remember, { capture: true });
  };
}
