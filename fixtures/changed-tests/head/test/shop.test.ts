import { Basket, price } from '../src/index';

export function testPrice(): boolean {
  return price(1) === 1.25;
}

export function testBasket(): boolean {
  const basket = new Basket();

  basket.add(1);

  return basket.total() === 1.25;
}
