const HIDDEN = /[\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu;

const NAMED_ESCAPES: Readonly<Record<string, string>> = { '\n': '\\n', '\r': '\\r', '\t': '\\t' };

function escaped(character: string): string {
  const code = character.codePointAt(0) ?? 0;

  return NAMED_ESCAPES[character] ?? `\\u{${code.toString(16)}}`;
}

export function visible(text: string): string {
  return text.replace(HIDDEN, escaped);
}
