import {
  FactKind,
  UnresolvedReason,
  type ReviewPackage,
  type SymbolId,
} from '@diffthread/core/types';
import { linksBetween } from './linked.js';
import {
  fullStep,
  gap,
  hunkOf,
  modified,
  packageOf,
  story,
  symbolIn,
  unchanged,
  useAt,
} from './review-package.js';

const [pay, send, refund, amount] = [
  'src/pay/pay',
  'src/pay/form/send',
  'src/pay/refund',
  'src/pay/form/fields/amount',
].map(symbolIn) as [SymbolId, SymbolId, SymbolId, SymbolId];
const [book, tax, log] = ['src/money/book', 'src/money/tax', 'src/lib/log'].map(symbolIn) as [
  SymbolId,
  SymbolId,
  SymbolId,
];

/**
 * Two stories in folders of three levels, which both pass `log`, that didn't change, on their way
 * to `src/money`.
 */
export function changeInFolders(): ReviewPackage {
  return packageOf({
    stories: [
      story(modified(pay, hunkOf(pay.filePath, 3, 1)), fullStep(modified(send), 1), {
        ...fullStep(modified(book, hunkOf(book.filePath, 2, 2)), 1),
        via: [log],
      }),
      story(
        modified(refund),
        { ...fullStep(modified(tax, hunkOf(tax.filePath, 1, 0)), 1), via: [log] },
        fullStep(modified(amount), 1),
      ),
    ],
    context: { symbols: [unchanged(log, 3)], edges: [], frontier: [] },
    facts: [
      { kind: FactKind.circularDependency, from: pay, to: send, path: [pay, send, pay] },
      { kind: FactKind.gap, symbol: book },
    ],
    edgeUses: [
      ...linksBetween(symbolIn)(
        'src/pay/pay > src/pay/form/send',
        'src/pay/form/send > src/pay/pay',
        'src/pay/pay > src/lib/log',
        'src/lib/log > src/money/book',
        'src/pay/refund > src/lib/log',
        'src/lib/log > src/money/tax',
        'src/pay/refund > src/pay/form/fields/amount',
        'src/pay/refund - src/money/book',
      ),
      { edge: gap(book, 'this.write()', UnresolvedReason.noSymbol), uses: [useAt(3)] },
    ],
  });
}
