export function ping(count: number): number {
  return count > 0 ? pong(count - 1) : 0;
}

export function pong(count: number): number {
  return ping(count);
}
