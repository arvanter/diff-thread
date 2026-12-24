import type { ChangedLines } from './model/changed-lines.js';

export function amount(count: number, one: string, many = `${one}s`): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

export function amountOfPieces(count: number): string {
  return amount(count, 'piece of code', 'pieces of code');
}

/** `a`, `a and b`, or `a, b and c`. */
export function listOf(items: readonly string[]): string {
  const last = items.slice(-1);

  return [items.slice(0, -1).join(', '), ...last].filter((part) => part !== '').join(' and ');
}

export function storyNumbers(numbers: readonly number[]): string {
  return `${numbers.length === 1 ? 'story' : 'stories'} ${listOf(numbers.map(String))}`;
}

export function amountOfLines({ added, removed }: ChangedLines, none = 'no changed line'): string {
  if (added > 0 && removed > 0) {
    return `${amount(added, 'line')} added, ${String(removed)} removed`;
  }

  if (added > 0) {
    return `${amount(added, 'line')} added`;
  }

  return removed > 0 ? `${amount(removed, 'line')} removed` : none;
}
