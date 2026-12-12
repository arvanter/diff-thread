import {
  ASTWithSource,
  Binary,
  BindingType,
  ImplicitReceiver,
  isNgContainer,
  ParsedEventType,
  ParseErrorLevel,
  parseTemplate,
  PropertyRead,
  R3TargetBinder,
  RecursiveAstVisitor,
  SafePropertyRead,
  SelectorMatcher,
  ThisReceiver,
  TmplAstBoundDeferredTrigger,
  TmplAstBoundText,
  TmplAstRecursiveVisitor,
  tmplAstVisitAll,
  type ArrowFunction,
  type AST,
  type BoundTarget,
  type Call,
  type SafeCall,
  type TmplAstBoundAttribute,
  type TmplAstBoundEvent,
  type TmplAstDeferredTrigger,
  type TmplAstElement,
  type TmplAstForLoopBlock,
  type TmplAstIcu,
  type TmplAstIfBlockBranch,
  type TmplAstLetDeclaration,
  type TmplAstSwitchBlock,
  type TmplAstSwitchBlockCase,
  type TmplAstTemplate,
} from '@angular/compiler';
import { compareCodePoints } from '../util/index.js';
import { TemplateAccess, type TemplateBindings, type TemplateFact } from './template-edges.js';

const TemplateBuiltIn = { any: '$any', event: '$event' } as const;

const TEMPLATE_BUILT_INS: ReadonlySet<string> = new Set(Object.values(TemplateBuiltIn));

type MemberAccess = PropertyRead | SafePropertyRead;

function hasSource(ast: AST): ast is ASTWithSource {
  return ast instanceof ASTWithSource;
}

function unwrapped(ast: AST): AST {
  return hasSource(ast) ? ast.ast : ast;
}

function isMemberAccess(ast: AST): ast is MemberAccess {
  return (
    (ast instanceof PropertyRead || ast instanceof SafePropertyRead) &&
    (ast.receiver instanceof ImplicitReceiver || ast.receiver instanceof ThisReceiver)
  );
}

class MemberVisitor extends RecursiveAstVisitor {
  readonly facts = new Map<string, TemplateFact>();
  private readonly arrowParameters: string[] = [];

  constructor(private readonly bound: BoundTarget<never>) {
    super();
  }

  override visitPropertyRead(ast: PropertyRead, context: unknown): void {
    this.readOrVisit(ast, context);
  }

  override visitSafePropertyRead(ast: SafePropertyRead, context: unknown): void {
    this.readOrVisit(ast, context);
  }

  override visitCall(ast: Call, context: unknown): void {
    this.callOrVisit(ast, context);
  }

  override visitSafeCall(ast: SafeCall, context: unknown): void {
    this.callOrVisit(ast, context);
  }

  override visitBinary(ast: Binary, context: unknown): void {
    if (Binary.isAssignmentOperation(ast.operation)) {
      this.writeOrVisit(ast.left, context);
      this.visit(ast.right, context);
    } else {
      super.visitBinary(ast, context);
    }
  }

  override visitArrowFunction(ast: ArrowFunction, context: unknown): void {
    const names = ast.parameters.map((parameter) => parameter.name);

    this.arrowParameters.push(...names);
    super.visitArrowFunction(ast, context);
    this.arrowParameters.splice(this.arrowParameters.length - names.length, names.length);
  }

  visitExpression(ast: AST): void {
    this.visit(ast, undefined);
  }

  writeOrVisit(ast: AST, context: unknown): void {
    const target = unwrapped(ast);
    const member = this.memberOf(target);

    if (member === undefined) {
      this.visit(target, context);
    } else {
      this.add(member, TemplateAccess.write);
    }
  }

  private readOrVisit(ast: MemberAccess, context: unknown): void {
    const member = this.memberOf(ast);

    if (member === undefined) {
      this.visit(ast.receiver, context);
    } else {
      this.add(member, TemplateAccess.read);
    }
  }

  private callOrVisit(ast: Call | SafeCall, context: unknown): void {
    const member = this.memberOf(ast.receiver);

    if (member === undefined) {
      this.visit(ast.receiver, context);
    } else {
      this.add(member, TemplateAccess.call);
    }

    this.visitAll(ast.args, context);
  }

  private memberOf(ast: AST): string | undefined {
    if (!isMemberAccess(ast) || this.bound.getExpressionTarget(ast) !== null) {
      return undefined;
    }

    const local = ast.receiver instanceof ImplicitReceiver && this.isLocalName(ast.name);

    return local ? undefined : ast.name;
  }

  private isLocalName(name: string): boolean {
    return TEMPLATE_BUILT_INS.has(name) || this.arrowParameters.includes(name);
  }

  private add(member: string, access: TemplateAccess): void {
    this.facts.set(`${member}\n${access}`, { member, access });
  }
}

class BindingVisitor extends TmplAstRecursiveVisitor {
  readonly tags = new Set<string>();

  constructor(private readonly members: MemberVisitor) {
    super();
  }

  override visitElement(element: TmplAstElement): void {
    if (
      element.name.includes('-') &&
      !element.name.startsWith(':') &&
      !isNgContainer(element.name)
    ) {
      this.tags.add(element.name);
    }

    super.visitElement(element);
  }

  override visitTemplate(template: TmplAstTemplate): void {
    tmplAstVisitAll(this, template.templateAttrs);
    super.visitTemplate(template);
  }

  override visitBoundAttribute(attribute: TmplAstBoundAttribute): void {
    if (attribute.type === BindingType.TwoWay) {
      this.members.writeOrVisit(attribute.value, undefined);
    } else {
      this.members.visitExpression(attribute.value);
    }
  }

  override visitBoundEvent(event: TmplAstBoundEvent): void {
    if (event.type !== ParsedEventType.TwoWay) {
      this.members.visitExpression(event.handler);
    }
  }

  override visitBoundText(text: TmplAstBoundText): void {
    this.members.visitExpression(text.value);
  }

  override visitIcu(icu: TmplAstIcu): void {
    for (const part of [...Object.values(icu.vars), ...Object.values(icu.placeholders)]) {
      if (part instanceof TmplAstBoundText) {
        this.visitBoundText(part);
      }
    }
  }

  override visitIfBlockBranch(branch: TmplAstIfBlockBranch): void {
    if (branch.expression !== null) {
      this.members.visitExpression(branch.expression);
    }

    super.visitIfBlockBranch(branch);
  }

  override visitForLoopBlock(block: TmplAstForLoopBlock): void {
    this.members.visitExpression(block.expression);
    this.members.visitExpression(block.trackBy);
    super.visitForLoopBlock(block);
  }

  override visitSwitchBlock(block: TmplAstSwitchBlock): void {
    this.members.visitExpression(block.expression);
    super.visitSwitchBlock(block);
  }

  override visitSwitchBlockCase(block: TmplAstSwitchBlockCase): void {
    if (block.expression !== null) {
      this.members.visitExpression(block.expression);
    }
  }

  override visitLetDeclaration(declaration: TmplAstLetDeclaration): void {
    this.members.visitExpression(declaration.value);
  }

  override visitDeferredTrigger(trigger: TmplAstDeferredTrigger): void {
    if (trigger instanceof TmplAstBoundDeferredTrigger) {
      this.members.visitExpression(trigger.value);
    }
  }
}

function compareFacts(left: TemplateFact, right: TemplateFact): number {
  return (
    compareCodePoints(left.member, right.member) || compareCodePoints(left.access, right.access)
  );
}

function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort(compareCodePoints);
}

/**
 * Reads the members, pipes and custom element tags a component template
 * uses, with Angular's own parser and binder. Template locals and Angular's
 * built-ins are never members. Never throws: a template that doesn't parse
 * gives one warning naming `path`.
 */
export function readTemplateBindings(text: string, path: string): TemplateBindings {
  const parsed = parseTemplate(text.replace(/\r\n?/g, '\n'), path);
  const errors = (parsed.errors ?? []).filter((error) => error.level === ParseErrorLevel.ERROR);
  const [first] = errors;

  if (first !== undefined) {
    const reason = first.msg.replace(/\s+/g, ' ').trim();

    return {
      facts: [],
      pipes: [],
      tags: [],
      warnings: [
        `${path}: the template could not be parsed, so its bindings are not linked: ${reason}`,
      ],
    };
  }

  const bound = new R3TargetBinder<never>(new SelectorMatcher()).bind({ template: parsed.nodes });
  const members = new MemberVisitor(bound);
  const bindings = new BindingVisitor(members);

  tmplAstVisitAll(bindings, parsed.nodes);

  return {
    facts: [...members.facts.values()].sort(compareFacts),
    pipes: sortedUnique(bound.getUsedPipes()),
    tags: sortedUnique(bindings.tags),
    warnings: [],
  };
}
