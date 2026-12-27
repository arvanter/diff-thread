import type { Box } from '../layout.js';

/** A file has the corners of a card. */
export const FrameKind = { box: 'box', card: 'card' } as const;

export type FrameKind = (typeof FrameKind)[keyof typeof FrameKind];

/** Of what is picked or lit. */
export interface Frame {
  /** Counted from the corner of the ground that it stands on: the map, a box or a folder. */
  place: Box;
  kind: FrameKind;
}
