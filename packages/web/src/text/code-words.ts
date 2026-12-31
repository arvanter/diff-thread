import { EdgeKind, type SymbolId } from '@diffthread/core/types';
import { capitalized, listOf, numberInWords } from './amounts.js';
import { isUnchanged, type CodeRef } from '../model/code-refs.js';
import type { SpotLines } from '../model/code-spots.js';
import type { Connection } from '../model/connections.js';
import { nameOf } from '../model/names.js';
import type { Place } from '../model/places.js';
import { visible } from './visible.js';
import { CHANGE_WORDS, SET_ASIDE_CODE_WORDS, SYMBOL_WORDS } from './words.js';

export interface NameWords {
  /** Before the name, for a part of a file or a component: `template of`. */
  part?: string;
  name: string;
}

export function nameWords(symbol: SymbolId): NameWords {
  const { part, text } = nameOf(symbol);

  return { ...(part === undefined ? {} : { part: `${part} of` }), name: visible(text) };
}

/** For a label or an attribute, which can't hold the `CodeName` component. */
export function nameInWords(symbol: SymbolId): string {
  const { part, name } = nameWords(symbol);

  return part === undefined ? name : `${part} ${name}`;
}

/** Words with names in them, which the page has to set off from its own words. */
export type WordsAndNames = readonly (string | SymbolId)[];

interface PathInWords {
  path: string;
  /** When `path` is shortened. */
  whole?: string;
}

export type WordsNamesAndPaths = readonly (WordsAndNames[number] | PathInWords)[];

/** Of a path the whole one. */
export function nameOrPath(name: Exclude<WordsNamesAndPaths[number], string>): string {
  return 'path' in name ? visible(name.whole ?? name.path) : nameInWords(name);
}

/** `pay references send`. */
export function linkInWords({
  from,
  to,
  isOldUse,
}: Pick<Connection, 'from' | 'to' | 'isOldUse'>): WordsAndNames {
  return [from.symbol, isOldUse ? ' referenced ' : ' references ', to.symbol];
}

/** `pay → log → pay`. */
export function circlePath(circle: readonly CodeRef[]): WordsAndNames {
  return circle.flatMap(({ symbol }, index) => (index === 0 ? [symbol] : [' → ', symbol]));
}

/** `pay references log, which references pay again`. */
export function circleInWords(circle: readonly CodeRef[]): WordsAndNames {
  const between = (index: number): string[] =>
    index === 0 ? [] : [index === 1 ? ' references ' : ', which references '];

  return [...circle.flatMap(({ symbol }, index) => [...between(index), symbol]), ' again'];
}

/** For an attribute, as `nameInWords`. */
export function plainWords(words: WordsNamesAndPaths): string {
  return words.map((part) => (typeof part === 'string' ? part : nameOrPath(part))).join('');
}

export function pathAndLine({ filePath, line }: Omit<Place, 'isOldCode'>): string {
  return visible(line === undefined ? filePath : `${filePath}:${String(line)}`);
}

/** `lines 3, 8`, without the path of the file. */
export function linesInWords({ lines, isOldCode, isPartlyUnknown }: SpotLines): string {
  const known =
    lines.length === 0 ? [] : [`${lines.length === 1 ? 'line' : 'lines'} ${lines.join(', ')}`];
  const unknown = isPartlyUnknown ? ['somewhere in the template'] : [];

  return `${[...known, ...unknown].join(' and ')}${isOldCode ? ' in the old code' : ''}`;
}

const USED: Readonly<Record<EdgeKind, string>> = {
  [EdgeKind.call]: 'called',
  [EdgeKind.reference]: 'referenced',
  [EdgeKind.typeUsage]: 'referenced as a type',
};

/** `Called and referenced as a type here`. */
export function usedHere(kinds: readonly EdgeKind[]): string {
  return `${capitalized(listOf(kinds.map((kind) => USED[kind])))} here`;
}

/** The same, after the path of the file unless that is the one the reader is in. */
export function linesIn(filePath: string, lines: SpotLines): string {
  const words = linesInWords(lines);

  return lines.filePath === filePath ? words : `${visible(lines.filePath)}, ${words}`;
}

export const UNKNOWN_PLACE = 'at a place that isn’t known';

/** What code is that isn't a piece of a story. */
export function outsideInWords(code: Pick<CodeRef, 'place' | 'setAside'>): string {
  if (code.setAside !== undefined) {
    return SET_ASIDE_CODE_WORDS[code.setAside];
  }

  if (code.place.isOldCode) {
    return 'not listed as removed';
  }

  return isUnchanged(code) ? 'unchanged code' : 'not in a story';
}

/** `function, added`, or what it is instead of a piece of a story. */
export function kindInWords({ piece, ...code }: CodeRef): string {
  return piece === undefined
    ? outsideInWords(code)
    : `${SYMBOL_WORDS[piece.change.kind]}, ${CHANGE_WORDS[piece.change.change]}`;
}

export function splitAfterDots(name: string): string[] {
  return name.split(/(?<=\.)/u);
}

export function oldLinksInWords(old: number): string {
  return `${numberInWords(old)} of its links ${old === 1 ? 'is' : 'are'} only in the old code`;
}
