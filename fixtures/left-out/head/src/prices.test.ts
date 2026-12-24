import { rounded } from './prices';

const NAME = 'arrondi à l\'unité';

export function testRounded(): string {
  return rounded(1.6) === 1 ? NAME : '';
}
