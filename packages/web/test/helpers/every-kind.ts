import {
  FactKind,
  FrontierReason,
  Side,
  type Fact,
  type ReviewPackage,
} from '@diffthread/core/types';
import {
  added,
  call,
  fullStep,
  hunkOf,
  missing,
  modified,
  packageOf,
  removed,
  sharedStep,
  story,
  symbolAt,
  unchanged,
  useAt,
} from './review-package.js';

const PAGE_FILE = 'src/features/orders/refunds/after-delivery/orders-after-delivery.page.ts';

const template = symbolAt(PAGE_FILE, 'OrdersAfterDeliveryPage.<template>');
const refund = symbolAt(PAGE_FILE, 'OrdersAfterDeliveryPage.refund');
const helper = symbolAt('src/helper.ts', 'helper');
const settle = symbolAt('src/settle.ts', 'settle');
const oldRefund = symbolAt('src/old-refund.ts', 'oldRefund');
const send = symbolAt('src/send.ts', 'send');

const FACTS: Fact[] = [
  ...[refund, settle].map((symbol) => ({ kind: FactKind.noChangedTest, symbol })),
  ...[template, refund, settle, oldRefund].flatMap((symbol): Fact[] => [
    { kind: FactKind.callersNotUpdated, symbol },
    { kind: FactKind.circularDependency, from: symbol, to: symbol, path: [symbol, helper, symbol] },
    { kind: FactKind.circularDependency, from: helper, to: symbol, path: [symbol, helper, symbol] },
    { kind: FactKind.widelyUsed, symbol, users: 1234 },
  ]),
];

/** One of every kind of card, line and row that the map has, with large numbers and long texts. */
export function everyKind(): ReviewPackage {
  return packageOf({
    stories: [
      story(
        modified(template, hunkOf(PAGE_FILE, 1234, 1234)),
        fullStep(modified(refund, hunkOf(PAGE_FILE, 1234, 1234)), 1),
        { ...fullStep(modified(settle, hunkOf('src/settle.ts', 1234, 1234)), 2), via: [helper] },
        fullStep(removed(oldRefund, hunkOf('src/old-refund.ts', 0, 1234)), 1),
      ),
      story(added(send, hunkOf('src/send.ts', 1234, 0)), sharedStep(refund, 0)),
    ],
    edgeUses: [
      { edge: call(template, refund), uses: [useAt(3)] },
      { edge: call(refund, helper), uses: [useAt(3)] },
      { edge: call(helper, settle), uses: [useAt(3)] },
      { edge: call(template, oldRefund), uses: [useAt(3, { side: Side.base })] },
      { edge: call(settle, template), uses: [useAt(3)] },
      { edge: call(settle, oldRefund), uses: [useAt(3, { side: Side.base })] },
      { edge: call(send, refund), uses: [useAt(3)] },
      ...['a', 'b', 'c', 'd', 'e'].map((key) =>
        missing(refund, `this.handlers[${key.repeat(60)}](...)`),
      ),
    ],
    facts: [...FACTS, { kind: FactKind.gap, symbol: refund }],
    context: {
      symbols: [unchanged(helper, 1234)],
      edges: [],
      frontier: [
        { symbol: template, reasons: [FrontierReason.callerCap], line: 1, hiddenCallers: 1234 },
        { symbol: helper, reasons: [FrontierReason.depthLimit], line: 1234 },
      ],
    },
  });
}
