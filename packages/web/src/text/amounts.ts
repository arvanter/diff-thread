import type { ChangedLines } from '../model/changed-lines.js';
import type { ReviewedCount } from '../model/reviewed.js';

const NUMBERS = new Intl.NumberFormat('en-US');

/** `1,990`. Not for the number of a line. */
export function numberInWords(count: number): string {
  return NUMBERS.format(count);
}

export function amount(count: number, one: string, many = `${one}s`): string {
  return `${numberInWords(count)} ${count === 1 ? one : many}`;
}

export function amountOfPieces(count: number): string {
  return amount(count, 'piece of code', 'pieces of code');
}

/** `2 of 5` */
export function formatCount({ count, all }: ReviewedCount): string {
  return `${numberInWords(count)} of ${numberInWords(all)}`;
}

/** `2 of 5 reviewed` */
export function amountReviewed(reviewed: ReviewedCount): string {
  return `${formatCount(reviewed)} reviewed`;
}

/** `2 of 5 pieces of code reviewed` */
export function piecesReviewed({ count, all }: ReviewedCount): string {
  return `${numberInWords(count)} of ${amountOfPieces(all)} reviewed`;
}

/** `3 left` */
export function formatAmountLeft(count: number): string {
  return `${numberInWords(count)} left`;
}

export function callersNotLoaded(count: number): string {
  return `${amount(count, 'more caller was', 'more callers were')} not loaded`;
}

/** `a`, `a and b`, or `a, b and c`. */
export function listOf(items: readonly string[]): string {
  const last = items.slice(-1);

  return [items.slice(0, -1).join(', '), ...last].filter((part) => part !== '').join(' and ');
}

export function capitalized(words: string): string {
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

export function storyNumbers(numbers: readonly number[]): string {
  return `${numbers.length === 1 ? 'story' : 'stories'} ${listOf(numbers.map(String))}`;
}

export function amountOfLines({ added, removed }: ChangedLines, none = 'no changed line'): string {
  if (added > 0 && removed > 0) {
    return `${amount(added, 'line')} added, ${numberInWords(removed)} removed`;
  }

  if (added > 0) {
    return `${amount(added, 'line')} added`;
  }

  return removed > 0 ? `${amount(removed, 'line')} removed` : none;
}
