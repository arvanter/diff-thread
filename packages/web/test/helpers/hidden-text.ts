/** Characters that names and code must never hide, and how they are written out. */
export const HIDDEN_TEXT = [
  { what: 'other control characters', text: '\u0000\u001b\u009b', shown: '\\u{0}\\u{1b}\\u{9b}' },
  { what: 'text-direction characters', text: '\u202ea\u2066', shown: '\\u{202e}a\\u{2066}' },
  {
    what: 'invisible characters',
    text: 'a\u200b\ufeff\u3164\u2800',
    shown: 'a\\u{200b}\\u{feff}\\u{3164}\\u{2800}',
  },
  { what: 'characters past the first plane', text: '\u{e0041}', shown: '\\u{e0041}' },
  { what: 'line and paragraph separators', text: '\u2028\u2029', shown: '\\u{2028}\\u{2029}' },
  { what: 'marks and private characters', text: '\ufff9\ue000', shown: '\\u{fff9}\\u{e000}' },
  { what: 'half a character', text: '\ud83d', shown: '\\u{d83d}' },
];
