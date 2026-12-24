import type { ChangedLines } from './model/changed-lines.js';

export function amount(count: number, one: string, many = `${one}s`): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

export function amountOfPieces(count: number): string {
  return amount(count, 'piece of code', 'pieces of code');
}

export function storyNumbers(numbers: readonly number[]): string {
  const last = String(numbers.at(-1));

  return numbers.length === 1
    ? `story ${last}`
    : `stories ${numbers.slice(0, -1).join(', ')} and ${last}`;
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
