export function pick(flag: boolean) {
  if (!flag) {
    return { b: 2 };
  }

  return { a: 1 };
}
