import { render, screen } from '@testing-library/react';
import { createElement, createRef, type FunctionComponent, type JSX } from 'react';
import type { Review } from '../../src/model/review.js';
import { usePageMemory } from '../../src/app/page-memory.js';
import type { SectionProps } from '../../src/app/section.js';

const heading = createRef<HTMLHeadingElement>();

/** Draws a section by itself, as on the first visit. */
export function showSection(section: FunctionComponent<SectionProps>, review: Review): HTMLElement {
  const WithMemory = (): JSX.Element =>
    createElement(section, { review, headingRef: heading, memory: usePageMemory(review) });

  render(<WithMemory />);

  return screen.getByRole('main');
}
