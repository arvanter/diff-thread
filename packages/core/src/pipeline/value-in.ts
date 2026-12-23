import { ts } from 'ts-morph';

/** An expression without the parentheses and types around it; any other node as it is. */
export function valueIn(node: ts.Node): ts.Node {
  let inner = node;

  while (
    ts.isParenthesizedExpression(inner) ||
    ts.isAsExpression(inner) ||
    ts.isSatisfiesExpression(inner) ||
    ts.isTypeAssertionExpression(inner) ||
    ts.isNonNullExpression(inner)
  ) {
    inner = inner.expression;
  }

  return inner;
}
