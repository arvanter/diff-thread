export type InOrder = <Thing>(all: readonly Thing[]) => Thing[];

export const asTheyAre: InOrder = (all) => [...all];

export const turnedAround: InOrder = (all) => [...all].reverse();

/** Every seventh first, then the ones after these, and so on. */
export const mixed: InOrder = (all) =>
  [0, 1, 2, 3, 4, 5, 6].flatMap((start) => all.filter((_, i) => i % 7 === start));
