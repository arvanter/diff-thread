import { ts } from 'ts-morph';

export function flatText(node: ts.Node): string {
  return node.getText().replace(/\s+/g, ' ').trim();
}

function accessDot(expression: ts.PropertyAccessExpression | ts.ElementAccessExpression): string {
  return expression.questionDotToken === undefined ? '' : '?.';
}

export function calleeHint(expression: ts.Expression): string {
  if (ts.isCallExpression(expression)) {
    return `${calleeHint(expression.expression)}(...)`;
  }

  if (ts.isPropertyAccessExpression(expression)) {
    const dot = accessDot(expression) || '.';

    return `${calleeHint(expression.expression)}${dot}${expression.name.text}`;
  }

  if (ts.isElementAccessExpression(expression)) {
    const key = flatText(expression.argumentExpression);

    return `${calleeHint(expression.expression)}${accessDot(expression)}[${key}]`;
  }

  if (ts.isNonNullExpression(expression)) {
    return `${calleeHint(expression.expression)}!`;
  }

  return flatText(expression);
}

export function patternKeyHint(
  source: ts.Expression | undefined,
  key: ts.ComputedPropertyName,
): string {
  const receiver = source === undefined ? '' : calleeHint(source);

  return `${receiver}[${flatText(key.expression)}]`;
}
