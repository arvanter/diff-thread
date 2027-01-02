import { useLayoutEffect } from 'react';
import { useMedia } from '../ui/use-media.js';

export const Theme = { system: 'system', light: 'light', dark: 'dark' } as const;

export type Theme = (typeof Theme)[keyof typeof Theme];

const ATTRIBUTE = 'data-theme';

/** In high contrast the colors are those of the system, whatever the reviewer chooses. */
export function useCanChooseTheme(): boolean {
  return !useMedia('(forced-colors: active)');
}

/** The styles follow the system while the page says nothing. */
export function useTheme(theme: Theme): void {
  useLayoutEffect(() => {
    if (theme === Theme.system) {
      return undefined;
    }

    const page = document.documentElement;

    page.setAttribute(ATTRIBUTE, theme);

    return () => {
      page.removeAttribute(ATTRIBUTE);
    };
  }, [theme]);
}
