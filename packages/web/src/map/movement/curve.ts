/** In milliseconds, as the styles have them. */
export const TIMES = { open: 300, move: 240 } as const;

/** The two points between the ends of the curve that the styles call `--ease`. */
const [FIRST, SECOND] = [
  { time: 0.3, way: 0 },
  { time: 0.2, way: 1 },
];

const HALVINGS = 24;

function onCurve(at: number, first: number, second: number): number {
  const left = 1 - at;

  return 3 * left * left * at * first + 3 * left * at * at * second + at * at * at;
}

/** How much of the way is behind it after so much of the time, both from 0 to 1. */
export function wayAfter(time: number): number {
  if (time <= 0 || time >= 1) {
    return time <= 0 ? 0 : 1;
  }

  let [low, high] = [0, 1];

  for (let i = 0; i < HALVINGS; i++) {
    const middle = (low + high) / 2;

    if (onCurve(middle, FIRST.time, SECOND.time) < time) {
      low = middle;
    } else {
      high = middle;
    }
  }

  return onCurve((low + high) / 2, FIRST.way, SECOND.way);
}

/** 0 up to `begin`, 1 from `end` on. */
export function shareOf(way: number, begin: number, end: number): number {
  return Math.min(1, Math.max(0, (way - begin) / (end - begin)));
}
