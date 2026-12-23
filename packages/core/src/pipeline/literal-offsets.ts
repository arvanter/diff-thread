import { ts } from 'ts-morph';

const ESCAPE = '\\';
const CRLF = '\r\n';

/**
 * The offset in the source file of each offset in the literal's value, up to
 * and including the first backslash, where nothing maps any more. Empty for a
 * literal with no closing quote.
 */
export function literalOffsets(literal: ts.StringLiteralLike, file: ts.SourceFile): number[] {
  if (literal.isUnterminated === true) {
    return [];
  }

  const { text } = file;
  const end = literal.getEnd() - 1;
  const joinsCrlf = ts.isNoSubstitutionTemplateLiteral(literal);
  const offsets: number[] = [];
  let source = literal.getStart(file) + 1;

  while (source < end && text[source] !== ESCAPE) {
    offsets.push(source);
    source += joinsCrlf && text.startsWith(CRLF, source) ? CRLF.length : 1;
  }

  offsets.push(source);

  return offsets;
}
