import { splitAfterDots } from '../text/code-words.js';

export interface CutText {
  shown: string;
  whole: string;
}

const CUT = '…';
const WIDEST_CHARACTER = 0.63;
const LETTER_OF_WORDS = 0.545;
const WIDE_FROM = 0x900;
const NARROW_SIGNS = [CUT, '−'];
const BETWEEN_WORDS = /(?<=[._/ -])|(?<=\P{Lu})(?=\p{Lu})/u;

/** How many characters of a monospace font are sure to fit; a wide one, as in Chinese, takes two. */
export function roomFor(width: number, fontSize: number): number {
  return Math.floor(width / (fontSize * WIDEST_CHARACTER));
}

function roomTakenBy(text: string): number {
  return Array.from(text).reduce(
    (room, character) =>
      room +
      ((character.codePointAt(0) ?? 0) < WIDE_FROM || NARROW_SIGNS.includes(character) ? 1 : 2),
    0,
  );
}

/** The most that a text in a monospace font can take. */
export function widthOf(text: string, fontSize: number): number {
  return roomTakenBy(text) * fontSize * WIDEST_CHARACTER;
}

/** About what words in the font of the system take, which can be wider on some computers. */
export function widthOfWords(words: string, fontSize: number): number {
  return roomTakenBy(words) * fontSize * LETTER_OF_WORDS;
}

function charactersFor(room: number, characters: readonly string[]): string[] {
  const kept: string[] = [];
  let left = room;

  for (const character of characters) {
    left -= roomTakenBy(character);

    if (left < 0) {
      break;
    }

    kept.push(character);
  }

  return kept;
}

export function cutEnd(text: string, room: number): string {
  return roomTakenBy(text) <= room
    ? text
    : `${charactersFor(room - 1, Array.from(text)).join('')}${CUT}`;
}

export function cutStart(text: string, room: number): string {
  return roomTakenBy(text) <= room
    ? text
    : `${CUT}${charactersFor(room - 1, Array.from(text).reverse())
        .reverse()
        .join('')}`;
}

/** For names that differ only at their start, or only at their end. */
export function cutMiddle(text: string, room: number): string {
  if (roomTakenBy(text) <= room) {
    return text;
  }

  const start = Math.floor((room - 1) / 2);
  const characters = Array.from(text);

  return [
    ...charactersFor(start, characters),
    CUT,
    ...charactersFor(room - 1 - start, characters.reverse()).reverse(),
  ].join('');
}

/** Keeps what comes after the last dot, which tells the names of one class apart. */
export function cutName(name: string, room: number): string {
  return splitAfterDots(name).length > 1 ? cutStart(name, room) : cutEnd(name, room);
}

function fill(lines: readonly string[], pieces: readonly string[], room: number): string[] {
  const filled = [...lines];

  for (const piece of pieces) {
    const longer = `${filled.at(-1) ?? ''}${piece}`;

    if (filled.length > 0 && roomTakenBy(longer) <= room) {
      filled[filled.length - 1] = longer;
    } else {
      filled.push(piece);
    }
  }

  return filled;
}

function wordLines(text: string, room: number): string[] {
  const words = text.split(BETWEEN_WORDS).flatMap((word) => fill([], Array.from(word), room));

  return fill([], words, room);
}

/** Breaks between two parts where it can, else between the words of a part. */
function linesOf(parts: readonly string[], room: number): string[] {
  return parts.reduce<string[]>(
    (before, part) =>
      roomTakenBy(part) <= room
        ? fill(before, [part], room)
        : [...before, ...wordLines(part, room)],
    [],
  );
}

/** Breaks a path after a slash where it can, and cuts its start to keep the last `most` lines. */
export function pathLines(path: string, room: number, most: number): string[] {
  const end = Array.from(path)
    .slice(-(most * room + 1))
    .join('');
  const lines = linesOf(end.split(/(?<=\/)/u), room);

  return lines.length <= most
    ? lines
    : [cutStart(lines.slice(0, lines.length - most + 1).join(''), room), ...lines.slice(1 - most)];
}

/** Breaks a name after a dot where it can, else between its words, and cuts it after `most` lines. */
export function nameLines(name: string, room: number, most: number): string[] {
  const start = Array.from(name)
    .slice(0, most * room + 1)
    .join('');
  const lines = linesOf(splitAfterDots(start), room);

  return lines.length <= most
    ? lines
    : [...lines.slice(0, most - 1), cutEnd(lines.slice(most - 1).join(''), room)];
}
