import { useMedia } from '../../ui/use-media.js';

const NO_LIGHT = '(prefers-reduced-motion: reduce), (forced-colors: active)';

/** False for a reader who asked their system for less motion or for high contrast colors, also when that changes. */
export function useWantsLight(): boolean {
  return !useMedia(NO_LIGHT);
}
