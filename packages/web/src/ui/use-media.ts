import { useCallback, useSyncExternalStore } from 'react';

/** Whether what a style can ask for with `@media` holds now, also when that changes. */
export function useMedia(query: string): boolean {
  const hearOfChanges = useCallback(
    (onChange: () => void) => {
      const asked = window.matchMedia(query);

      asked.addEventListener('change', onChange);

      return () => {
        asked.removeEventListener('change', onChange);
      };
    },
    [query],
  );

  return useSyncExternalStore(hearOfChanges, () => window.matchMedia(query).matches);
}
