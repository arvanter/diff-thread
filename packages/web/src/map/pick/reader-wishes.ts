import { useSyncExternalStore } from 'react';

const NO_LIGHT = '(prefers-reduced-motion: reduce), (forced-colors: active)';

function isLightUnwanted(): boolean {
  return window.matchMedia(NO_LIGHT).matches;
}

function hearOfChanges(onChange: () => void): () => void {
  const asked = window.matchMedia(NO_LIGHT);

  asked.addEventListener('change', onChange);

  return () => {
    asked.removeEventListener('change', onChange);
  };
}

/** False for a reader who asked their system for less motion or for high contrast colors, also when that changes. */
export function useWantsLight(): boolean {
  return !useSyncExternalStore(hearOfChanges, isLightUnwanted);
}
