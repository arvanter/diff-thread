import type { JSX, MouseEvent, ReactNode } from 'react';
import { Section, addressOf } from '../app/section.js';
import { MainLink } from './tool.js';

interface MapLinkProps {
  children: ReactNode;
  /** The next step of a view, and not a link in a text. */
  isMain?: boolean;
  /** What to show on the map. Left out for a click that opens a new tab or window. */
  onOpen?: () => void;
}

export const MapLink = ({ children, isMain = false, onOpen }: MapLinkProps): JSX.Element => {
  const href = addressOf(Section.map);

  const onPress = ({ altKey, ctrlKey, metaKey, shiftKey }: MouseEvent): void => {
    if (!altKey && !ctrlKey && !metaKey && !shiftKey) {
      onOpen?.();
    }
  };

  return isMain ? (
    <MainLink href={href} onPress={onPress}>
      {children}
    </MainLink>
  ) : (
    <a href={href} className="text-link" onClick={onPress}>
      {children}
    </a>
  );
};
