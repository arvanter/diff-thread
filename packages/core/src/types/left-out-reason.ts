/** Why a review package lists a file without its content. The first that holds is given. */
export const LeftOutReason = {
  binary: 'binary',
  tooLarge: 'too-large',
  notUtf8: 'not-utf-8',
} as const;

export type LeftOutReason = (typeof LeftOutReason)[keyof typeof LeftOutReason];

/** The most a review package holds of one file on one side, or of one set-aside file's diff, in bytes of UTF-8. */
export const MAX_CONTENT_BYTES = 1_000_000;
