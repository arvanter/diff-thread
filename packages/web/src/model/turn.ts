/** In an order that goes round at both ends. */
export const Turn = { next: 1, previous: -1 } as const;

export type Turn = (typeof Turn)[keyof typeof Turn];
