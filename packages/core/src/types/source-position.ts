/**
 * A place in a file's text, the same for an LF and a CRLF checkout:
 * `line` is 1-based and counts `\n` only, as git counts lines (a lone `\r`,
 * U+2028 and U+2029 don't end a line); `column` is 0-based, in UTF-16 code
 * units from the start of that line.
 */
export interface SourcePosition {
  line: number;
  column: number;
}
