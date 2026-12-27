/** How code that is linked with a pick stands to it. */
export const LinkWay = {
  in: 'in',
  out: 'out',
  both: 'both',
} as const;

export type LinkWay = (typeof LinkWay)[keyof typeof LinkWay];
