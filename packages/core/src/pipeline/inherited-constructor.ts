import { ts } from 'ts-morph';

export type Inherited =
  { declarations: ts.Node[] } | { parameter: ts.Declaration } | { untypedBase: ts.Expression };

export type BasePart = { baseClass: ts.ClassLikeDeclaration } | Inherited;

interface MemberBase {
  member: ts.Type;
  expression: ts.Expression;
  parameter: ts.Declaration | undefined;
}

export function ownConstructor(
  declaration: ts.ClassLikeDeclaration,
): ts.ConstructorDeclaration | undefined {
  return declaration.members.find(ts.isConstructorDeclaration);
}

export function extendingClass(clause: ts.HeritageClause): ts.ClassLikeDeclaration | undefined {
  return clause.token === ts.SyntaxKind.ExtendsKeyword && ts.isClassLike(clause.parent)
    ? clause.parent
    : undefined;
}

export function extendedBase(declaration: ts.ClassLikeDeclaration): ts.Expression | undefined {
  return declaration.heritageClauses?.find(
    (clause) => clause.token === ts.SyntaxKind.ExtendsKeyword,
  )?.types[0]?.expression;
}

function classOf(type: ts.Type): ts.ClassLikeDeclaration | undefined {
  const declaration = type.getSymbol()?.valueDeclaration;

  return declaration !== undefined && ts.isClassLike(declaration) ? declaration : undefined;
}

function parameterNamed(
  checker: ts.TypeChecker,
  expression: ts.Expression,
): ts.Declaration | undefined {
  let current = expression;

  while (ts.isParenthesizedExpression(current) || ts.isNonNullExpression(current)) {
    current = current.expression;
  }

  const declaration = ts.isIdentifier(current)
    ? checker.getSymbolAtLocation(current)?.valueDeclaration
    : undefined;
  const root =
    declaration !== undefined && ts.isBindingElement(declaration)
      ? ts.walkUpBindingElementsAndPatterns(declaration)
      : declaration;

  return root !== undefined && ts.isParameter(root) ? declaration : undefined;
}

function constructDeclarations(checker: ts.TypeChecker, type: ts.Type): ts.Node[] {
  const declarations = checker
    .getSignaturesOfType(type, ts.SignatureKind.Construct)
    .flatMap((signature): ts.Node[] =>
      signature.declaration === undefined ? [] : [signature.declaration],
    );

  return declarations.filter((declaration, index) => declarations.indexOf(declaration) === index);
}

function basePart(
  checker: ts.TypeChecker,
  { member, expression, parameter }: MemberBase,
): BasePart {
  const baseClass = classOf(member);

  if (baseClass !== undefined) {
    return { baseClass };
  }

  if (parameter !== undefined) {
    return { parameter };
  }

  return (member.flags & ts.TypeFlags.Any) !== 0
    ? { untypedBase: expression }
    : { declarations: constructDeclarations(checker, member) };
}

export function basesOf(checker: ts.TypeChecker, expression: ts.Expression): BasePart[] {
  const type = checker.getTypeAtLocation(expression);
  const parameter = parameterNamed(checker, expression);

  return (type.isUnion() ? type.types : [type]).map((member) =>
    basePart(checker, { member, expression, parameter }),
  );
}

export function inheritedConstructors(checker: ts.TypeChecker, base: ts.Expression): Inherited[] {
  const seen = new Set<ts.ClassLikeDeclaration>();

  const fromClass = (declaration: ts.ClassLikeDeclaration): Inherited[] => {
    if (seen.has(declaration)) {
      return [];
    }

    seen.add(declaration);

    const own = ownConstructor(declaration);
    const next = own === undefined ? extendedBase(declaration) : undefined;

    if (own !== undefined) {
      return [{ declarations: [own] }];
    }

    return next === undefined ? [] : climb(next);
  };

  const climb = (expression: ts.Expression): Inherited[] =>
    basesOf(checker, expression).flatMap((part) =>
      'baseClass' in part ? fromClass(part.baseClass) : [part],
    );

  return climb(base);
}
