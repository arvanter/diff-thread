import type { JSX, ReactNode } from 'react';
import { Section, addressOf } from '../app/section.js';

interface MapLinkProps {
  children: ReactNode;
  className?: string;
  /** What to show on the map. Left out for a click that opens a new tab or window. */
  onOpen?: () => void;
}

export const MapLink = ({
  children,
  className = 'text-link',
  onOpen,
}: MapLinkProps): JSX.Element => (
  <a
    href={addressOf(Section.map)}
    className={className}
    onClick={({ altKey, ctrlKey, metaKey, shiftKey }) => {
      if (!altKey && !ctrlKey && !metaKey && !shiftKey) {
        onOpen?.();
      }
    }}
  >
    {children}
  </a>
);
