export const retired = `
export function oldReport(total: number): string {
  return 'Total: ' + String(total);
}
`;

export function report(total: number): string {
  return String(total);
}
