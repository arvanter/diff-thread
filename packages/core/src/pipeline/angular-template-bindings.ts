import {
  ASTWithSource,
  Binary,
  BindingType,
  ImplicitReceiver,
  Interpolation,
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
  type ParseSourceSpan,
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
import { compareSpans, type Span } from './symbol-index.js';
import {
  TemplateAccess,
  WHOLE_TEMPLATE,
  type TemplateBindings,
  type TemplateFact,
  type TemplatePlace,
} from './template-edges.js';

const TemplateBuiltIn = { any: '$any', event: '$event' } as const;

const TEMPLATE_BUILT_INS: ReadonlySet<string> = new Set(Object.values(TemplateBuiltIn));

const Interpolated = { start: '{{', end: '}}', comment: '//', escape: '\\' } as const;

const QUOTES: ReadonlySet<string> = new Set(["'", '"', '`']);

const ENTITY_START = /&[#A-Za-z]/g;

const UNGUARDED = Number.POSITIVE_INFINITY;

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

function countBelow(sorted: readonly number[], value: number): number {
  let low = 0;
  let high = sorted.length;

  while (low < high) {
    const middle = Math.floor((low + high) / 2);

    if ((sorted[middle] ?? value) < value) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }

  return low;
}

function positionsOf(text: string, pattern: RegExp): number[] {
  return [...text.matchAll(pattern)].map((match) => match.index);
}

function spanOf(span: ParseSourceSpan): Span {
  return { start: span.start.offset, end: span.end.offset };
}

interface ScanState {
  quote: string | undefined;
  comment: boolean;
}

function startsEntity(text: string, at: number): boolean {
  return text.slice(at, at + 2).search(ENTITY_START) === 0;
}

function entityAt(text: string, at: number): number | undefined {
  if (startsEntity(text, at)) {
    return at;
  }

  return text[at] === Interpolated.escape && startsEntity(text, at + 1) ? at + 1 : undefined;
}

function skippedAfter(text: string, at: number, state: ScanState): number {
  const char = text[at] ?? '';

  state.comment ||= state.quote === undefined && text.startsWith(Interpolated.comment, at);

  if (char === Interpolated.escape) {
    return 1;
  }

  if (char === state.quote) {
    state.quote = undefined;
  } else if (!state.comment && state.quote === undefined && QUOTES.has(char)) {
    state.quote = char;
  }

  return 0;
}

function scanInterpolation(
  text: string,
  from: number,
  limit: number,
): { ampersand: number } | { end: number } {
  const state: ScanState = { quote: undefined, comment: false };

  for (let at = from; at < limit; at += 1) {
    const entity = entityAt(text, at);

    if (entity !== undefined) {
      return { ampersand: entity };
    }

    if (state.quote === undefined && text.startsWith(Interpolated.end, at)) {
      return { end: at + Interpolated.end.length };
    }

    at += skippedAfter(text, at, state);
  }

  return { end: limit };
}

class EntityGuards {
  private readonly ampersands: number[];

  constructor(private readonly text: string) {
    this.ampersands = positionsOf(text, ENTITY_START);
  }

  firstIn(span: Span | undefined): number {
    if (span === undefined) {
      return UNGUARDED;
    }

    const first = this.ampersands[countBelow(this.ampersands, span.start)];

    return first !== undefined && first < span.end ? first : UNGUARDED;
  }

  firstInInterpolations(span: Span): number {
    for (let at = span.start; at < span.end;) {
      const open = this.text.indexOf(Interpolated.start, at);

      if (
        open < 0 ||
        open >= span.end ||
        this.firstIn({ start: open, end: span.end }) === UNGUARDED
      ) {
        return UNGUARDED;
      }

      const scanned = scanInterpolation(this.text, open + Interpolated.start.length, span.end);

      if ('ampersand' in scanned) {
        return scanned.ampersand;
      }

      at = scanned.end;
    }

    return UNGUARDED;
  }
}

class MemberVisitor extends RecursiveAstVisitor {
  readonly facts = new Map<string, TemplateFact>();
  private readonly arrowParameters: string[] = [];
  private guard = UNGUARDED;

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

  visitExpression(ast: AST, guard: number): void {
    this.guard = guard;
    this.visit(ast, undefined);
  }

  visitWrite(ast: AST, guard: number): void {
    this.guard = guard;
    this.writeOrVisit(ast, undefined);
  }

  private writeOrVisit(ast: AST, context: unknown): void {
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

  private memberOf(ast: AST): MemberAccess | undefined {
    if (!isMemberAccess(ast) || this.bound.getExpressionTarget(ast) !== null) {
      return undefined;
    }

    const local = ast.receiver instanceof ImplicitReceiver && this.isLocalName(ast.name);

    return local ? undefined : ast;
  }

  private isLocalName(name: string): boolean {
    return TEMPLATE_BUILT_INS.has(name) || this.arrowParameters.includes(name);
  }

  private add(at: MemberAccess, access: TemplateAccess): void {
    const key = `${at.name}\n${access}`;
    const fact = this.facts.get(key) ?? { member: at.name, access, places: [] };
    const { start, end } = at.nameSpan;

    fact.places.push(start >= this.guard ? WHOLE_TEMPLATE : { start, end });
    this.facts.set(key, fact);
  }
}

class BindingVisitor extends TmplAstRecursiveVisitor {
  readonly tags = new Set<string>();
  private templateGuard: number | undefined;

  constructor(
    private readonly members: MemberVisitor,
    private readonly guards: EntityGuards,
  ) {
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
    const starts = template.templateAttrs.map((attribute) => attribute.sourceSpan.start.offset);
    const end = template.startSourceSpan.end.offset;

    this.templateGuard = this.guards.firstIn({ start: Math.min(end, ...starts), end });
    tmplAstVisitAll(this, template.templateAttrs);
    this.templateGuard = undefined;
    super.visitTemplate(template);
  }

  override visitBoundAttribute(attribute: TmplAstBoundAttribute): void {
    const guard = this.templateGuard ?? this.attributeGuard(attribute);

    if (attribute.type === BindingType.TwoWay) {
      this.members.visitWrite(attribute.value, guard);
    } else {
      this.members.visitExpression(attribute.value, guard);
    }
  }

  override visitBoundEvent(event: TmplAstBoundEvent): void {
    if (event.type !== ParsedEventType.TwoWay) {
      this.members.visitExpression(event.handler, this.guards.firstIn(spanOf(event.handlerSpan)));
    }
  }

  override visitBoundText(text: TmplAstBoundText): void {
    this.members.visitExpression(
      text.value,
      this.guards.firstInInterpolations(spanOf(text.sourceSpan)),
    );
  }

  override visitIcu(icu: TmplAstIcu): void {
    for (const part of [...Object.values(icu.vars), ...Object.values(icu.placeholders)]) {
      if (part instanceof TmplAstBoundText) {
        this.members.visitExpression(part.value, UNGUARDED);
      }
    }
  }

  override visitIfBlockBranch(branch: TmplAstIfBlockBranch): void {
    if (branch.expression !== null) {
      this.members.visitExpression(branch.expression, UNGUARDED);
    }

    super.visitIfBlockBranch(branch);
  }

  override visitForLoopBlock(block: TmplAstForLoopBlock): void {
    this.members.visitExpression(block.expression, UNGUARDED);
    this.members.visitExpression(block.trackBy, UNGUARDED);
    super.visitForLoopBlock(block);
  }

  override visitSwitchBlock(block: TmplAstSwitchBlock): void {
    this.members.visitExpression(block.expression, UNGUARDED);
    super.visitSwitchBlock(block);
  }

  override visitSwitchBlockCase(block: TmplAstSwitchBlockCase): void {
    if (block.expression !== null) {
      this.members.visitExpression(block.expression, UNGUARDED);
    }
  }

  override visitLetDeclaration(declaration: TmplAstLetDeclaration): void {
    this.members.visitExpression(declaration.value, UNGUARDED);
  }

  override visitDeferredTrigger(trigger: TmplAstDeferredTrigger): void {
    if (trigger instanceof TmplAstBoundDeferredTrigger) {
      this.members.visitExpression(trigger.value, UNGUARDED);
    }
  }

  private attributeGuard(attribute: TmplAstBoundAttribute): number {
    const value = attribute.valueSpan === undefined ? undefined : spanOf(attribute.valueSpan);

    if (value === undefined || !(unwrapped(attribute.value) instanceof Interpolation)) {
      return this.guards.firstIn(value);
    }

    return this.guards.firstInInterpolations(value);
  }
}

function comparePlaces(left: TemplatePlace, right: TemplatePlace): number {
  if (left === WHOLE_TEMPLATE || right === WHOLE_TEMPLATE) {
    return Number(right === WHOLE_TEMPLATE) - Number(left === WHOLE_TEMPLATE);
  }

  return compareSpans(left, right);
}

function sortedUniquePlaces(places: readonly TemplatePlace[]): TemplatePlace[] {
  const sorted = [...places].sort(comparePlaces);

  return sorted.filter((place, index) => {
    const previous = sorted[index - 1];

    return previous === undefined || comparePlaces(previous, place) !== 0;
  });
}

function offsetsInGiven(given: string): (offset: number) => number {
  const collapsed = positionsOf(given, /\r\n/g).map((at, index) => at - index);

  return (offset) => offset + countBelow(collapsed, offset);
}

function placesInGiven(
  given: string,
  toGiven: (offset: number) => number,
  fact: TemplateFact,
): TemplatePlace[] {
  return sortedUniquePlaces(
    fact.places.map((place) => {
      if (place === WHOLE_TEMPLATE) {
        return place;
      }

      const start = toGiven(place.start);
      const end = toGiven(place.end);

      return given.slice(start, end) === fact.member ? { start, end } : WHOLE_TEMPLATE;
    }),
  );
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
 * uses, with Angular's own parser and binder, and every place each member's
 * name is written, as offsets into `text`. Template locals and Angular's
 * built-ins are never members. Never throws: a template that doesn't parse
 * gives one warning naming `path`.
 */
export function readTemplateBindings(text: string, path: string): TemplateBindings {
  const normalised = text.replace(/\r\n?/g, '\n');
  const parsed = parseTemplate(normalised, path, { preserveWhitespaces: true });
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
  const bindings = new BindingVisitor(members, new EntityGuards(normalised));

  tmplAstVisitAll(bindings, parsed.nodes);

  const toGiven = offsetsInGiven(text);

  return {
    facts: [...members.facts.values()]
      .map((fact) => ({ ...fact, places: placesInGiven(text, toGiven, fact) }))
      .sort(compareFacts),
    pipes: sortedUnique(bound.getUsedPipes()),
    tags: sortedUnique(bindings.tags),
    warnings: [],
  };
}
