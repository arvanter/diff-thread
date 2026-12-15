const NAMED_ESCAPES: Readonly<Record<string, string>> = { '\n': '\\n', '\r': '\\r', '\t': '\\t' };

function escapeCharacter(character: string): string {
  const code = character.codePointAt(0) ?? 0;

  return NAMED_ESCAPES[character] ?? `\\x${code.toString(16).padStart(2, '0')}`;
}

export function printable(text: string): string {
  // eslint-disable-next-line no-control-regex -- matching control characters is the point: they are escaped before reaching a terminal
  return text.replace(/[\u0000-\u001f\u007f-\u009f]/gu, escapeCharacter);
}
