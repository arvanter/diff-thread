export function listUsers(query: Record<string, string>): string[] {
  return Object.keys(query);
}

export function countUsers(): number {
  return 0;
}
