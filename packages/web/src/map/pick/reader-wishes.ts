import { useMedia } from '../../ui/use-media.js';

const LESS_MOTION = '(prefers-reduced-motion: reduce)';
const NO_LIGHT = `${LESS_MOTION}, (forced-colors: active)`;

export function wantsLessMotion(): boolean {
  return window.matchMedia(LESS_MOTION).matches;
}

/** False for a reader who asked their system for less motion or for high contrast colors, also when that changes. */
export function useWantsLight(): boolean {
  return !useMedia(NO_LIGHT);
}
