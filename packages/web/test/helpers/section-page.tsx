import { act, render, screen } from '@testing-library/react';
import { createElement, createRef, useEffect, type FunctionComponent, type JSX } from 'react';
import type { Review } from '../../src/model/review.js';
import { usePageMemory, type PageMemory } from '../../src/app/page-memory.js';
import type { SectionProps } from '../../src/app/section.js';

const heading = createRef<HTMLHeadingElement>();
const shown: Partial<Pick<PageMemory, 'change' | 'changeReviewed'>> = {};

/** Draws a section by itself, as on the first visit. */
export function showSection(section: FunctionComponent<SectionProps>, review: Review): HTMLElement {
  const WithMemory = (): JSX.Element => {
    const memory = usePageMemory(review);

    useEffect(() => {
      shown.change = memory.change;
      shown.changeReviewed = memory.changeReviewed;
    }, [memory.change, memory.changeReviewed]);

    return createElement(section, { review, headingRef: heading, memory });
  };

  render(<WithMemory />);

  return screen.getByRole('main');
}

/** Changes the state of the map while the section is shown. */
export function changeMap(...[next]: Parameters<PageMemory['change']>): void {
  act(() => {
    shown.change?.(next);
  });
}

/** Changes the marks while the section is shown. */
export function changeMarks(...[next]: Parameters<PageMemory['changeReviewed']>): void {
  act(() => {
    shown.changeReviewed?.(next);
  });
}
