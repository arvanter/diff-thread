import type { JSX, ReactNode } from 'react';
import { isSecondPress } from '../ui/second-press.js';

interface BoxTitleProps {
  id: string;
  /** Its name in words, as the title can be cut off. */
  label: string;
  isOpen: boolean;
  /** The ids of what else the box says. */
  aboutIds: readonly string[];
  onToggle: () => void;
  onFocus: (title: Element) => void;
  children: ReactNode;
}

/** The title of a box on the map, which opens and closes it. */
export const BoxTitle = ({
  id,
  label,
  isOpen,
  aboutIds,
  onToggle,
  onFocus,
  children,
}: BoxTitleProps): JSX.Element => (
  <h2>
    <button
      type="button"
      id={id}
      aria-expanded={isOpen}
      aria-label={label}
      aria-describedby={aboutIds.length === 0 ? undefined : aboutIds.join(' ')}
      onClick={(event) => {
        if (!isSecondPress(event)) {
          onToggle();
        }
      }}
      onFocus={({ currentTarget }) => {
        onFocus(currentTarget);
      }}
    >
      {children}
    </button>
  </h2>
);
