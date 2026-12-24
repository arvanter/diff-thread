import { price } from './price';

export class Basket {
  private readonly amounts: number[] = [];

  add(amount: number): void {
    this.amounts.push(Math.max(amount, 0));
  }

  total(): number {
    return this.amounts.reduce((sum, amount) => sum + price(amount), 0);
  }
}
