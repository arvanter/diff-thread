export function total(items: number[]): number {
  return items.reduce((sum, item) => sum + Math.max(item, 0), 0);
}

export class Cart {
  private readonly items: number[] = [];

  add(item: number): void {
    if (item > 0) {
      this.items.push(item);
    }
  }
}
