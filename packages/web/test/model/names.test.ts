import { describe, expect, it } from 'vitest';
import { nameOf } from '../../src/model/names.js';
import { symbolAt } from '../helpers/review-package.js';

const FILE = 'src/cards/card.html';

const NAMES = [
  { given: 'OrderService.placeOrder', name: { text: 'OrderService.placeOrder' } },
  { given: '<module>', name: { part: 'top-level code', text: 'card.html' } },
  { given: 'Card.<template>', name: { part: 'template', text: 'Card' } },
  { given: 'A.Card.<styles>', name: { part: 'styles', text: 'A.Card' } },
  { given: '<template>', name: { part: 'template', text: 'card.html' } },
  { given: '<styles>', name: { part: 'styles', text: 'card.html' } },
  { given: "Card.'a.b.<template>'", name: { text: "Card.'a.b.<template>'" } },
];

describe('nameOf', () => {
  it.each(NAMES)('gives $given as $name', ({ given, name }) => {
    expect(nameOf(symbolAt(FILE, given))).toStrictEqual(name);
  });
});
