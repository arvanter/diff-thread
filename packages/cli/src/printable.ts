const NAMED_ESCAPES: Readonly<Record<string, string>> = { '\n': '\\n', '\r': '\\r', '\t': '\\t' };

const CONTROLS_ESCAPED_BY_JSON = String.raw`\u0000-\u001f`;
const CONTROLS_LEFT_BY_JSON = String.raw`\u007f-\u009f`;
const DIRECTION_AND_LINE = String.raw`\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069`;

const CONTROL_PATTERN = new RegExp(`[${CONTROLS_ESCAPED_BY_JSON}${CONTROLS_LEFT_BY_JSON}]`, 'gu');
const DIRECTION_AND_LINE_PATTERN = new RegExp(`[${DIRECTION_AND_LINE}]`, 'gu');
const LEFT_BY_JSON_PATTERN = new RegExp(`[${CONTROLS_LEFT_BY_JSON}${DIRECTION_AND_LINE}]`, 'gu');

function toHex(character: string): string {
  return (character.codePointAt(0) ?? 0).toString(16);
}

function escapeControl(character: string): string {
  return NAMED_ESCAPES[character] ?? `\\x${toHex(character).padStart(2, '0')}`;
}

export function printable(text: string): string {
  return text
    .replace(CONTROL_PATTERN, escapeControl)
    .replace(DIRECTION_AND_LINE_PATTERN, (character) => `\\u{${toHex(character)}}`);
}

/** Reads back as the same values. */
export function printableJson(json: string): string {
  return json.replace(
    LEFT_BY_JSON_PATTERN,
    (character) => `\\u${toHex(character).padStart(4, '0')}`,
  );
}
