import { describe, expect, it } from 'vitest';
import { isUnder } from '../src/pipeline/is-under.js';

const CART = { repoId: 'repo', filePath: 'src/cart.ts', qualifiedName: 'Cart' };

describe('isUnder', () => {
  it.each([
    { what: 'itself', symbol: CART, isInside: true },
    { what: 'a member', symbol: { ...CART, qualifiedName: 'Cart.add' }, isInside: true },
    { what: 'a longer name', symbol: { ...CART, qualifiedName: 'Cartoon' }, isInside: false },
    {
      what: 'one of the same name in another file',
      symbol: { ...CART, filePath: 'src/b.ts' },
      isInside: false,
    },
    {
      what: 'one of the same name in another repo',
      symbol: { ...CART, repoId: 'other' },
      isInside: false,
    },
  ])('is $isInside for $what', ({ symbol, isInside }) => {
    expect(isUnder(symbol, CART)).toBe(isInside);
  });
});
