import type { Box } from '../layout.js';

export const FrameKind = {
  box: 'box',
  /** Also of a closed file. */
  card: 'card',
  /** What stands for a card in a closed file. */
  square: 'square',
} as const;

export type FrameKind = (typeof FrameKind)[keyof typeof FrameKind];

/** Of what is picked or lit. */
export interface Frame {
  /** Counted from the corner of the ground that it stands on: the map, a box or a folder. */
  place: Box;
  kind: FrameKind;
}
