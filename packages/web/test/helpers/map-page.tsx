import { act, fireEvent, screen, within } from '@testing-library/react';
import type { ReviewPackage } from '@diffthread/core/types';
import type { PageMemory } from '../../src/app/page-memory.js';
import { openStep } from '../../src/code/panel-state.js';
import { MapSection } from '../../src/map/map-section.js';
import {
  MapKind,
  keepInSight,
  leaveGroups,
  shownMap,
  toggleFolders,
  type MapState,
} from '../../src/map/map-state.js';
import { reviewOf, type Review } from '../../src/model/review.js';
import { findPageMemory } from './find-page-memory.js';
import { textOf } from './page-text.js';
import { SHARED_PARTS } from './parts.js';
import { standInForResizeObserver } from './resize-observer.js';
import { showSection } from './section-page.js';

/** Draws the section by itself, as on the first visit. */
export function showMap(reviewPackage: ReviewPackage): HTMLElement {
  standInForResizeObserver();

  return showSection(MapSection, reviewOf(reviewPackage));
}

/** With the card of the open code in sight, as the way back to “Files” has it. */
function goToHiddenMap(next: (state: MapState, review: Review) => MapState): void {
  const { memory, review } = findPageMemory() as { memory: PageMemory; review: Review };

  act(() => {
    memory.change((state) => keepInSight(next(state, review), openStep(memory.panel)?.card));
  });
}

/** Without what leads there from the overview. */
export function goToStories(): void {
  goToHiddenMap((state, review) =>
    shownMap(state) === MapKind.folder ? toggleFolders(state, review) : leaveGroups(state),
  );
}

/** No button of the page leads there any more. */
export function goToFolders(): void {
  goToHiddenMap((state, review) =>
    shownMap(state) === MapKind.folder ? state : toggleFolders(state, review),
  );
}

export function goToFiles(): void {
  press(screen.getByRole('button', { name: 'Back to Files' }));
}

export function mapNow(): string | undefined {
  return document.querySelector<HTMLElement>('[data-map]')?.dataset.map;
}

/** Draws the section by itself, with the map by story. */
export function showStories(reviewPackage: ReviewPackage): HTMLElement {
  const section = showMap(reviewPackage);

  goToStories();

  return section;
}

/** The part of the map that moves. */
export function movingMap(): HTMLElement {
  return screen.getByRole('application');
}

/** The button in the title of a box of files stands for that box. */
export function boxOrFile(stop: Element): Element {
  const { boxTitle, group } = SHARED_PARTS;

  return (stop.matches(boxTitle) ? stop.closest(group) : null) ?? stop;
}

function namedAs(element: Element): string {
  return boxOrFile(element).getAttribute('aria-label') ?? textOf(element);
}

/** The section for the code beside the map. */
export function panel(): HTMLElement {
  return screen.getByRole('region', { name: 'Code panel' });
}

export function isOpen(): boolean {
  return screen.queryByRole('region', { name: 'Code panel' }) !== null;
}

export function inPanel(name: string | RegExp): HTMLElement {
  return within(panel()).getByRole('button', { name });
}

/** The arrows in the bar of the panel, which mark nothing. */
export function nextInPanel(): HTMLElement {
  return inPanel('Next, without a mark');
}

export function previousInPanel(): HTMLElement {
  return inPanel('Previous');
}

/** What the keyboard stops at on the map, in the order of the page, apart from the buttons for a path or a circle. */
export function stops(): HTMLElement[] {
  const { box, boxTitle, circleButton, file, group } = SHARED_PARTS;

  const stop = `${box} button:not(${SHARED_PARTS.pathButton}, ${circleButton}), ${box} [tabindex="0"], ${group}[tabindex="0"], ${boxTitle}, ${file}`;

  // jsdom finds a list of selectors in another order than that of the page.
  return [...movingMap().querySelectorAll<HTMLElement>('*')].filter((each) => each.matches(stop));
}

export function pathButton(story: number): HTMLElement {
  return within(movingMap()).getByRole('button', { name: `Path of story ${String(story)}` });
}

/** The button for the circles that close at a card, card by card. */
export function circleButtons(): HTMLElement[] {
  return [...movingMap().querySelectorAll<HTMLElement>(SHARED_PARTS.circleButton)];
}

export function stopNames(): string[] {
  return stops().map(namedAs);
}

export function stopNamed(name: string | RegExp): HTMLElement {
  const [found, ...more] = stops().filter((stop) =>
    typeof name === 'string' ? namedAs(stop) === name : name.test(namedAs(stop)),
  );

  if (found === undefined || more.length > 0) {
    throw new Error(`${found === undefined ? 'Nothing' : 'More than one stop'} is ${String(name)}`);
  }

  return found;
}

/** Without the key, jsdom doesn't always take the focus for one the keyboard gave. */
export function tabTo(stop: HTMLElement): void {
  fireEvent.keyDown(document.body, { key: 'Tab' });
  act(() => {
    stop.focus();
  });
}

export function viewButton(): HTMLElement {
  return screen.getByRole('button', { name: 'View' });
}

/** The panel of “View”, which this opens. */
export function openView(): HTMLElement {
  if (viewButton().getAttribute('aria-expanded') !== 'true') {
    press(viewButton());
  }

  return screen.getByRole('group', { name: 'View of the map' });
}

const IN_VIEW = ['Cards', 'Theme'];

/** A button beside the map, by the name of its group. Above the boxes of files it is in “View”, which this opens. */
export function tool(group: string, name: string | RegExp): HTMLElement {
  const isInView =
    IN_VIEW.includes(group) && screen.queryByRole('button', { name: 'View' }) !== null;
  const around = isInView ? within(openView()) : screen;

  return within(around.getByRole('group', { name: group })).getByRole('button', { name });
}

export function press(button: HTMLElement): void {
  fireEvent.click(button);
}

function pixelsOf(element: HTMLElement): number[] {
  const { left, top, width, height } = element.style;

  return [left, top, width, height].map((value) => Number.parseFloat(value));
}

/** What the page says about what is lit. */
export function status(): string {
  return textOf(screen.getByRole('status'));
}

/** Of the path, in front of the boxes. */
export function pathLines(): number {
  return movingMap().querySelectorAll('.path-on-top .line').length;
}

export function boxesOnMap(selector: string): number[][] {
  return [...movingMap().querySelectorAll<HTMLElement>(selector)].map(pixelsOf);
}

const PRESSABLE = '.pressable-line';

/** What can be pressed over each line, story by story. */
export function pressableLines(): Element[] {
  return [...movingMap().querySelectorAll(PRESSABLE)];
}

export function pressLine(index: number): void {
  const line = pressableLines()[index];

  if (line === undefined) {
    throw new Error(`The map has no line ${String(index)} to press.`);
  }

  fireEvent.click(line);
}

/** Each line and arrow head as an SVG path, without the icons of buttons. */
export function linesOnMap(): string[] {
  return [...movingMap().querySelectorAll(`svg:not(button svg) path:not(${PRESSABLE})`)].flatMap(
    (path) => (path.getAttribute('d') ?? '').split(/(?=M)/u),
  );
}

/** How the map is moved and zoomed: its own corner on the screen, and its scale. */
export function viewNow(): { x: number; y: number; zoom: number } {
  const style = movingMap().querySelector<HTMLElement>(SHARED_PARTS.viewport)?.style.transform;
  const [x = NaN, y = NaN, zoom = NaN] = (style ?? '')
    .split(/translate\(|px, ?|px\) scale\(|\)/u)
    .filter((part) => part !== '')
    .map(Number);

  return { x, y, zoom };
}

/** Where a story's title, a card, or a box of files is on the screen: left, top, right, bottom. */
export function onScreen(titleOrStop: HTMLElement): number[] {
  const { x, y, zoom } = viewNow();
  const stop = boxOrFile(titleOrStop) as HTMLElement;
  const { box, card, group } = SHARED_PARTS;
  const [storyLeft = NaN, storyTop = NaN] = stop.matches(group)
    ? [0, 0]
    : pixelsOf(stop.closest(box) ?? stop);
  const [left = NaN, top = NaN, width = NaN, height = NaN] = stop.matches(`${card}, ${group}`)
    ? pixelsOf(stop)
    : [0, 0, 0, 0];

  return [
    x + (storyLeft + left) * zoom,
    y + (storyTop + top) * zoom,
    x + (storyLeft + left + width) * zoom,
    y + (storyTop + top + height) * zoom,
  ].map((value) => Math.round(value));
}
