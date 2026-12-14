declare const require: (id: string) => unknown;

export const required = require('../src/cart.ts');

export async function loadLater(): Promise<unknown> {
  return import('../src/cart.ts');
}
