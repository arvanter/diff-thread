/** Goes between the brackets of a pattern: every character that can't be seen by itself. */
export const HIDDEN = String.raw`\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}\u2800`;

const HIDDEN_CHARACTERS = new RegExp(`[${HIDDEN}]`, 'gu');

const NAMED_ESCAPES: Readonly<Record<string, string>> = { '\n': '\\n', '\r': '\\r', '\t': '\\t' };

export function escaped(character: string): string {
  const code = character.codePointAt(0) ?? 0;

  return NAMED_ESCAPES[character] ?? `\\u{${code.toString(16)}}`;
}

export function visible(text: string): string {
  return text.replace(HIDDEN_CHARACTERS, escaped);
}
