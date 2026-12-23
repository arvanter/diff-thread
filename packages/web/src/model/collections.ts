export function lookupBy<T, K>(
  items: readonly T[],
  keyOf: (item: T) => K,
): (key: K) => readonly T[] {
  const groups = new Map<K, T[]>();

  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key) ?? [];

    groups.set(key, group);
    group.push(item);
  }

  return (key) => groups.get(key) ?? [];
}

/** So many steps on from an item, or back with a negative number, and round after the last one. */
export function itemAfter<T>(items: readonly T[], index: number, steps: number): T | undefined {
  return items[(index + steps + items.length) % items.length];
}

/** The same order in every browser and language. */
export function compareTexts(left: string, right: string): number {
  return Number(left > right) - Number(left < right);
}

export function uniqueBy<T>(items: readonly T[], keyOf: (item: T) => unknown): T[] {
  const seen = new Set<unknown>();

  return items.filter((item) => {
    const key = keyOf(item);
    const isFirst = !seen.has(key);

    seen.add(key);

    return isFirst;
  });
}
