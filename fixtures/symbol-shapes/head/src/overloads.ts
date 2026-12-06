export function parse(input: string): number;
export function parse(input: number): number;
export function parse(input: boolean): number;
export function parse(input: string | number | boolean): number {
  return Number(input);
}
