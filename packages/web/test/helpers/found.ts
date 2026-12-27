export function found<T>(item: T | undefined): T {
  if (item === undefined) {
    throw new Error('Not in this change.');
  }

  return item;
}
