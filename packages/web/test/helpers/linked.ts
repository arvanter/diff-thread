import { Side, type EdgeUses, type SymbolId } from '@diffthread/core/types';
import { call, useAt } from './review-package.js';

/** `a > b` for a link in the new code, `a - b` for one that only the old code had, `a ~ b` without a place. */
export function linksBetween(at: (name: string) => SymbolId): (...texts: string[]) => EdgeUses[] {
  return (...texts) =>
    texts.map((text) => {
      const [from = '', sign, to = ''] = text.split(' ');
      const side = sign === '-' ? Side.base : Side.head;

      return { edge: call(at(from), at(to)), uses: sign === '~' ? [] : [useAt(3, { side })] };
    });
}
