import { useSyncExternalStore, type RefObject } from 'react';
import type { PageMemory } from './page-memory.js';
import type { Review } from '../model/review.js';

export const Section = {
  overview: 'overview',
  map: 'map',
  gaps: 'gaps',
  setAside: 'set-aside',
} as const;

export type Section = (typeof Section)[keyof typeof Section];

export interface SectionProps {
  review: Review;
  /** The section's `h1`, which gets the focus when the section is opened. */
  headingRef: RefObject<HTMLHeadingElement | null>;
  memory: PageMemory;
}

export function addressOf(section: Section): string {
  return `#${section}`;
}

function openSection(): Section {
  const { hash } = window.location;

  return Object.values(Section).find((section) => addressOf(section) === hash) ?? Section.overview;
}

/** For a button; a link has the address itself. */
export function goToSection(section: Section): void {
  window.location.hash = addressOf(section);
}

function onAddressChange(notify: () => void): () => void {
  window.addEventListener('hashchange', notify);

  return () => {
    window.removeEventListener('hashchange', notify);
  };
}

export function useSection(): Section {
  return useSyncExternalStore(onAddressChange, openSection);
}
