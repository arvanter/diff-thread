import { SPACE } from '../../ui/values.js';
import type { Size } from '../card-text.js';

/** Below it a text on the map is too small to read. */
export const READABLE_ZOOM = 0.6;
/** Around a map that is shown as a whole. */
export const MARGIN = SPACE.part;

/** The largest map that is shown as a whole with a text that can be read. */
export function readableSize(window: Size): Size {
  return {
    width: (window.width - 2 * MARGIN) / READABLE_ZOOM,
    height: (window.height - 2 * MARGIN) / READABLE_ZOOM,
  };
}
