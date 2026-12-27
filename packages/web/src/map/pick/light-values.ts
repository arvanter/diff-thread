import { LinkWay } from '../../model/link-way.js';

/** Pixels of the screen in a second, at every zoom. All lengths below are pixels of the map. */
export const SPEED = 190;

/** In milliseconds. */
export const TIMES = {
  beforeFirst: 500,
  betweenWaves: 200,
  untilAllIsAsBefore: 1600,
  leastRound: 2400,
} as const;

export const BAND = {
  length: 190,
  /** How much larger than the pick the shape on its glow is. */
  out: 3,
  blur: 5,
  /** So that nothing of the blur is cut off. */
  room: 30,
} as const;

/** The dashes lie on each other, and fade to both sides together. */
export const DASHES = [90, 78, 66, 54, 42, 30, 18, 8] as const;

/** `before` and `lasts` in milliseconds, `strongestAt` as a part of `lasts`. */
export const SPOT = {
  reach: 95,
  before: 400,
  lasts: 1500,
  strongestAt: 1 / 3,
  strength: 0.95,
} as const;

function atStrength(color: string, strength: number): string {
  return `color-mix(in srgb, ${color} ${String(100 * strength)}%, transparent)`;
}

export const COLORS = {
  band: 'light-dark(#cddaff, #ffffff)',
  bandOnGlow: `light-dark(${atStrength('#4f7dff', 0.75)}, ${atStrength('#d3deff', 0.5)})`,
  spot: '#ffffff',
} as const;

/** As the map colors the line. */
export const LineColor = { ...LinkWay, path: 'path' } as const;

export type LineColor = (typeof LineColor)[keyof typeof LineColor];

export function colorOnLine(name: LineColor): string {
  return atStrength(`color-mix(in srgb, var(--${name}) 25%, #ffffff)`, 0.2);
}

const ACROSS_THE_BAND = [0, 0.04, 0.16, 0.42, 0.78, 1, 0.78, 0.42, 0.16, 0.04, 0];

export const BAND_MASK = `linear-gradient(to right, ${ACROSS_THE_BAND.map(
  (strength) => `rgb(0 0 0 / ${String(strength)})`,
).join(', ')}) no-repeat 0 0 / ${String(BAND.length)}px 100%`;

export function maskAround(x: number, y: number): string {
  const place = `${String(SPOT.reach)}px at ${String(x)}px ${String(y)}px`;

  return `radial-gradient(circle ${place}, #000000, rgb(0 0 0 / 0.6) 30%, rgb(0 0 0 / 0.2) 65%, transparent)`;
}
