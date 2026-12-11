import { ts } from 'ts-morph';

const INJECT_DECORATOR = 'Inject';
const INJECT_FUNCTION = 'inject';

function calledName(call: ts.Expression): string | undefined {
  if (!ts.isCallExpression(call)) {
    return undefined;
  }

  const { expression } = call;

  if (ts.isIdentifier(expression)) {
    return expression.text;
  }

  return ts.isPropertyAccessExpression(expression) ? expression.name.text : undefined;
}

export function hasInjectionToken(parameter: ts.ParameterDeclaration): boolean {
  return (ts.getDecorators(parameter) ?? []).some((decorator) => {
    const call = decorator.expression;

    return (
      calledName(call) === INJECT_DECORATOR &&
      ts.isCallExpression(call) &&
      call.arguments.length > 0
    );
  });
}

export function injectedToken(property: ts.PropertyDeclaration): ts.Expression | undefined {
  const { initializer } = property;

  return initializer !== undefined &&
    calledName(initializer) === INJECT_FUNCTION &&
    ts.isCallExpression(initializer)
    ? initializer.arguments[0]
    : undefined;
}
