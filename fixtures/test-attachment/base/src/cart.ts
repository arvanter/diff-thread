export function total(items: number[]): number {
  return items.reduce((sum, item) => sum + item, 0);
}

export class Cart {
  private readonly items: number[] = [];

  add(item: number): void {
    this.items.push(item);
  }
}
