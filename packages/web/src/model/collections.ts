export function lookupBy<T>(
  items: readonly T[],
  keyOf: (item: T) => string,
): (key: string) => readonly T[] {
  const groups = new Map<string, T[]>();

  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key) ?? [];

    groups.set(key, group);
    group.push(item);
  }

  return (key) => groups.get(key) ?? [];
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
