export const Side = { base: 'base', head: 'head' } as const;

export type Side = (typeof Side)[keyof typeof Side];
