/** Which checkout something was read from: `base` (the merge-base) or `head`. */
export const Side = { base: 'base', head: 'head' } as const;

export type Side = (typeof Side)[keyof typeof Side];
