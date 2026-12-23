import { ts } from 'ts-morph';
import {
  EdgeKind,
  SymbolKind,
  UnresolvedReason,
  symbolIdToKey,
  type Edge,
  type EdgeUse,
  type SymbolId,
  type Side,
} from '../types/index.js';
import { compareCodePoints, errorCode, UNKNOWN_ERROR } from '../util/index.js';
import { memberTarget, type TargetSide } from './edge-targets.js';
import { FILE_START, positionAt, positionAtOffset, textLineStarts } from './line-span.js';
import { literalOffsets } from './literal-offsets.js';
import type { Caller } from './reference-search.js';
import type { Span } from './symbol-index.js';
import {
  nameKey,
  ResourceRole,
  type LinkedResource,
  type LinkedResources,
  type ResourceSymbol,
} from './resource-owners.js';
import {
  edgeKey,
  isTemplate,
  targetEdge,
  uniqueSortedEdges,
  type Located,
  type LocatedSymbol,
  type LocatedTemplate,
} from './symbol-walk.js';

export const TemplateAccess = { call: 'call', read: 'read', write: 'write' } as const;

export type TemplateAccess = (typeof TemplateAccess)[keyof typeof TemplateAccess];

export const WHOLE_TEMPLATE = 'whole-template';

/** Offsets into the template text as given, or the whole template when the place could not be confirmed. */
export type TemplatePlace = Span | typeof WHOLE_TEMPLATE;

export interface TemplateFact {
  /** A member of the class using the template, named through the implicit or `this` receiver. */
  member: string;
  access: TemplateAccess;
  /** Where the member's name is written: unique, the whole template first, then by start, then end. */
  places: TemplatePlace[];
}

export interface TemplateBindings {
  /** Sorted by member, then access, by code point; one per pair. */
  facts: TemplateFact[];
  /** Pipe names used, sorted by code point. */
  pipes: string[];
  /** Custom element tags used, sorted by code point. */
  tags: string[];
  /** One entry when the template could not be read; the lists are then empty. */
  warnings: string[];
}

export type InlineTemplate = { text: string; literal: ts.StringLiteralLike } | { gap: string };

export interface TemplateSupport {
  readBindings: (text: string, path: string) => TemplateBindings;
  inlineTemplate: (declaration: ts.ClassDeclaration) => InlineTemplate | undefined;
}

/** A use without its side: in `filePath` when given, else in the file of the edge's `from`. */
export type TemplateUse = Omit<EdgeUse, 'side'>;

type PlaceReader = (fact: TemplateFact) => TemplateUse[];

interface FactEdge {
  edge: Edge;
  fact: TemplateFact;
}

interface MadeEdge {
  edge: Edge;
  uses: readonly TemplateUse[];
}

interface TemplateWalk {
  edges: readonly Edge[];
  uses: ReadonlyMap<string, readonly TemplateUse[]>;
}

interface ParsedTemplate {
  bindings: TemplateBindings;
  text: string;
  starts: number[];
}

interface InlineRead {
  bindings: TemplateBindings;
  literal?: ts.StringLiteralLike;
}

interface SideLinks {
  bySymbol: Map<string, LinkedResource[]>;
  byUser: Map<string, LinkedResource[]>;
}

function sideLinks(resources: readonly LinkedResource[]): SideLinks {
  const links: SideLinks = { bySymbol: new Map(), byUser: new Map() };

  for (const resource of resources) {
    const key = nameKey(resource.symbol);

    links.bySymbol.set(key, [...(links.bySymbol.get(key) ?? []), resource]);

    for (const user of resource.users) {
      links.byUser.set(nameKey(user), [...(links.byUser.get(nameKey(user)) ?? []), resource]);
    }
  }

  return links;
}

function quoted(names: readonly string[]): string {
  return names.map((name) => `\`${name}\``).join(', ');
}

function hintOf(fact: TemplateFact): string {
  if (fact.access === TemplateAccess.call) {
    return `${fact.member}(...)`;
  }

  return fact.access === TemplateAccess.write ? `${fact.member} = ...` : fact.member;
}

function instanceType(located: LocatedSymbol): ts.Type | undefined {
  const declaration = located.entry.declarations.find(ts.isClassDeclaration);

  return declaration === undefined
    ? undefined
    : located.side.checker.getTypeAtLocation(declaration);
}

function factEdges(
  owner: LocatedSymbol,
  facts: readonly TemplateFact[],
  from: SymbolId,
): FactEdge[] {
  const type = instanceType(owner);
  const who =
    from.filePath === owner.symbol.filePath ? owner.symbol.qualifiedName : nameKey(owner.symbol);

  return facts.flatMap((fact) => {
    const isCall = fact.access === TemplateAccess.call;
    const kind = isCall ? EdgeKind.call : EdgeKind.reference;
    const member =
      type === undefined ? undefined : owner.side.checker.getPropertyOfType(type, fact.member);
    const target =
      member === undefined
        ? { reason: UnresolvedReason.templateMember }
        : memberTarget(owner.side, member, { repoId: from.repoId, isCall });
    const edge = targetEdge(from, { kind, target, hint: `${who}: ${hintOf(fact)}` });

    return edge === undefined ? [] : [{ edge, fact }];
  });
}

function inFile(parsed: ParsedTemplate, filePath: string | undefined): PlaceReader {
  const file = filePath === undefined ? {} : { filePath };
  const at = (offset: number): TemplateUse['start'] => positionAtOffset(parsed.starts, offset);
  const whole: TemplateUse = {
    ...file,
    start: FILE_START,
    end: at(parsed.text.length),
    exact: false,
  };

  return (fact) =>
    fact.places.map((place) =>
      place === WHOLE_TEMPLATE ? whole : { ...file, start: at(place.start), end: at(place.end) },
    );
}

function inLiteral(literal: ts.StringLiteralLike): PlaceReader {
  const file = literal.getSourceFile();
  const offsets = literalOffsets(literal, file);
  const whole: TemplateUse = {
    start: positionAt(file, literal.getStart(file)),
    end: positionAt(file, literal.getEnd()),
    exact: false,
  };

  const exactly = (place: Span, member: string): TemplateUse | undefined => {
    const start = offsets[place.start];
    const end = offsets[place.end];

    return start === undefined || end === undefined || file.text.slice(start, end) !== member
      ? undefined
      : { start: positionAt(file, start), end: positionAt(file, end) };
  };

  return (fact) =>
    fact.places.map(
      (place) => (place === WHOLE_TEMPLATE ? undefined : exactly(place, fact.member)) ?? whole,
    );
}

function madeFrom(found: readonly FactEdge[], read: PlaceReader): MadeEdge[] {
  return found.map(({ edge, fact }) => ({ edge, uses: read(fact) }));
}

function walkOf(made: readonly MadeEdge[]): TemplateWalk {
  const uses = new Map<string, TemplateUse[]>();

  for (const { edge, uses: found } of made) {
    const key = edgeKey(edge);

    uses.set(key, [...(uses.get(key) ?? []), ...found]);
  }

  return { edges: uniqueSortedEdges(made.map(({ edge }) => edge)), uses };
}

function entryUses(
  resource: LinkedResource,
  user: ResourceSymbol,
  file: ts.SourceFile,
): TemplateUse[] {
  const key = nameKey(user);

  return resource.entries
    .filter((entries) => nameKey(entries.user) === key)
    .flatMap(({ entries }) => entries)
    .map((span) => ({ start: positionAt(file, span.start), end: positionAt(file, span.end) }));
}

function referenceEdge(from: SymbolId, to: SymbolId): Edge {
  return { resolved: true, from, to, kind: EdgeKind.reference };
}

const NO_BINDINGS: TemplateBindings = { facts: [], pipes: [], tags: [], warnings: [] };

export class TemplateLinks {
  private readonly links: ReadonlyMap<TargetSide, SideLinks>;
  private readonly parsed = new Map<string, ParsedTemplate>();
  private readonly walks = new Map<string, TemplateWalk>();
  private readonly walksBySymbol = new Map<string, TemplateWalk[]>();
  private readonly backLinks = new Set<string>();

  constructor(
    sides: Readonly<Record<Side, TargetSide>>,
    linked: LinkedResources,
    private readonly support: TemplateSupport,
  ) {
    this.links = new Map([
      [sides.base, sideLinks(linked.base)],
      [sides.head, sideLinks(linked.head)],
    ]);
  }

  locate(symbol: SymbolId, side: TargetSide): LocatedTemplate | undefined {
    return this.locateAll(symbol, side)[0];
  }

  isSearchable(located: LocatedTemplate): boolean {
    return !located.resource.shared;
  }

  ownerOf(located: LocatedTemplate): LocatedSymbol | undefined {
    const [user] = located.resource.users;

    return located.resource.shared || user === undefined
      ? undefined
      : this.classAt(located.side, user, located.symbol.repoId);
  }

  outgoing(located: Located): readonly Edge[] {
    return this.walk(located).edges;
  }

  /** The uses the walks of `edge.from` on `side` recorded for `edge`; none when no walk made it. */
  recordedUses(side: TargetSide, edge: Edge): TemplateUse[] {
    const key = edgeKey(edge);

    return (this.walksBySymbol.get(this.symbolKey(side, edge.from)) ?? []).flatMap(
      (walk) => walk.uses.get(key) ?? [],
    );
  }

  /** Whether a walk made `edge` as a shared file's link back to a class, which has no place. */
  isSharedBackLink(edge: Edge): boolean {
    return this.backLinks.has(edgeKey(edge));
  }

  ensureWalked(side: TargetSide, symbol: SymbolId): void {
    const templates = this.locateAll(symbol, side);

    for (const template of templates) {
      this.walk(template);
    }

    if (templates.length > 0 || this.walksBySymbol.has(this.symbolKey(side, symbol))) {
      return;
    }

    const entry = side.entryOf(symbol);

    if (entry !== undefined) {
      this.walk({ side, symbol, entry });
    }
  }

  callers(located: Located): Caller[] {
    const targetKey = symbolIdToKey(located.symbol);

    return this.candidates(located)
      .map((caller) => ({
        key: symbolIdToKey(caller.symbol),
        caller,
        edges: this.outgoing(caller).filter(
          (edge) => edge.resolved && symbolIdToKey(edge.to) === targetKey,
        ),
      }))
      .filter((caller) => caller.edges.length > 0)
      .sort((left, right) => compareCodePoints(left.key, right.key));
  }

  warningsOf(located: Located): string[] {
    const { pipes, tags, warnings } = this.bindingsOf(located);
    const unlinked = [
      ...(pipes.length > 0 ? [`pipes ${quoted(pipes)}`] : []),
      ...(tags.length > 0 ? [`elements ${quoted(tags)}`] : []),
    ];

    return unlinked.length === 0
      ? warnings
      : [...warnings, `${this.describe(located)}: not linked: ${unlinked.join('; ')}`];
  }

  private describe(located: Located): string {
    if (!isTemplate(located)) {
      return `${located.symbol.filePath} (inline template of ${nameKey(located.symbol)})`;
    }

    const { side, resource } = located;
    const users = resource.users
      .map((user) => nameKey({ ...user, filePath: side.headPathOf(user.filePath) }))
      .sort(compareCodePoints);

    return `${side.headPathOf(resource.path)} (template of ${users.join(', ')})`;
  }

  private locateAll(symbol: SymbolId, side: TargetSide): LocatedTemplate[] {
    return (this.links.get(side)?.bySymbol.get(nameKey(symbol)) ?? []).map((resource) => ({
      side,
      symbol,
      resource,
    }));
  }

  private symbolKey(side: TargetSide, symbol: SymbolId): string {
    return `${side.loaded.root}\n${symbolIdToKey(symbol)}`;
  }

  private walk(located: Located): TemplateWalk {
    const resource = isTemplate(located) ? located.resource.path : '';
    const key = `${located.side.loaded.root}\n${resource}\n${symbolIdToKey(located.symbol)}`;
    const cached = this.walks.get(key);

    if (cached !== undefined) {
      return cached;
    }

    const walk = walkOf(
      isTemplate(located) ? this.templateEdges(located) : this.classEdges(located),
    );
    const symbolKey = this.symbolKey(located.side, located.symbol);

    this.walks.set(key, walk);
    this.walksBySymbol.set(symbolKey, [...(this.walksBySymbol.get(symbolKey) ?? []), walk]);

    return walk;
  }

  private bindingsOf(located: Located): TemplateBindings {
    if (isTemplate(located)) {
      return located.resource.kind === ResourceRole.template
        ? this.parse(located).bindings
        : NO_BINDINGS;
    }

    return this.inline(located)?.bindings ?? NO_BINDINGS;
  }

  private templateEdges(located: LocatedTemplate): MadeEdge[] {
    const { side, symbol, resource } = located;
    const owners = resource.users.flatMap((user) => this.classAt(side, user, symbol.repoId) ?? []);
    const parsed = resource.kind === ResourceRole.template ? this.parse(located) : undefined;
    const read: PlaceReader =
      parsed === undefined ? () => [] : inFile(parsed, resource.shared ? undefined : resource.path);

    return owners.flatMap((owner) => [
      ...madeFrom(factEdges(owner, parsed?.bindings.facts ?? [], symbol), read),
      ...(resource.shared ? [this.backLink(symbol, owner.symbol)] : []),
    ]);
  }

  private backLink(from: SymbolId, to: SymbolId): MadeEdge {
    const edge = referenceEdge(from, to);

    this.backLinks.add(edgeKey(edge));

    return { edge, uses: [] };
  }

  private ownLinks(located: LocatedSymbol): MadeEdge[] {
    const user = this.userOf(located);

    if (user === undefined) {
      return [];
    }

    return this.resourcesOf(located)
      .filter((resource) => !resource.shared)
      .map((resource) => ({
        edge: referenceEdge(located.symbol, { repoId: located.symbol.repoId, ...resource.symbol }),
        uses: entryUses(resource, user.symbol, user.file),
      }));
  }

  private classEdges(located: LocatedSymbol): MadeEdge[] {
    if (located.entry.kind !== SymbolKind.class) {
      return [];
    }

    const inline = this.inline(located);

    return [
      ...this.ownLinks(located),
      ...(inline?.literal === undefined
        ? []
        : madeFrom(
            factEdges(located, inline.bindings.facts, located.symbol),
            inLiteral(inline.literal),
          )),
    ];
  }

  private candidates(located: Located): Located[] {
    if (isTemplate(located)) {
      return [this.ownerOf(located) ?? []].flat();
    }

    if (located.entry.kind === SymbolKind.class) {
      return this.resourcesOf(located)
        .filter((resource) => resource.shared)
        .map((resource) => this.located(located.side, resource, located.symbol.repoId));
    }

    const owner = this.classOfMember(located);

    if (owner === undefined) {
      return [];
    }

    return [
      ...this.resourcesOf(owner)
        .filter((resource) => resource.kind === ResourceRole.template)
        .map((resource) => this.located(owner.side, resource, owner.symbol.repoId)),
      owner,
    ];
  }

  private located(side: TargetSide, resource: LinkedResource, repoId: string): LocatedTemplate {
    return { side, symbol: { repoId, ...resource.symbol }, resource };
  }

  private userOf(
    located: LocatedSymbol,
  ): { symbol: ResourceSymbol; file: ts.SourceFile } | undefined {
    const file = located.entry.declarations[0]?.getSourceFile();
    const path = file === undefined ? undefined : located.side.repoPath(file);

    return file === undefined || path === undefined
      ? undefined
      : { symbol: { filePath: path, qualifiedName: located.entry.qualifiedName }, file };
  }

  private resourcesOf(located: LocatedSymbol): LinkedResource[] {
    const user = this.userOf(located);

    return user === undefined
      ? []
      : (this.links.get(located.side)?.byUser.get(nameKey(user.symbol)) ?? []);
  }

  private classOfMember(located: LocatedSymbol): LocatedSymbol | undefined {
    const { qualifiedName } = located.entry;
    const dot = qualifiedName.lastIndexOf('.');
    const file = located.entry.declarations[0]?.getSourceFile();
    const path = file === undefined ? undefined : located.side.repoPath(file);

    return dot < 0 || path === undefined
      ? undefined
      : this.classAt(
          located.side,
          { filePath: path, qualifiedName: qualifiedName.slice(0, dot) },
          located.symbol.repoId,
        );
  }

  private classAt(
    side: TargetSide,
    user: ResourceSymbol,
    repoId: string,
  ): LocatedSymbol | undefined {
    const file = side.sourceFile(user.filePath);
    const entry =
      file === undefined || side.isExternal(file)
        ? undefined
        : side
            .index(file)
            .entries.find(
              (candidate) =>
                candidate.qualifiedName === user.qualifiedName &&
                candidate.kind === SymbolKind.class,
            );
    const declaration = entry?.declarations.find(ts.isClassDeclaration);
    const found = declaration === undefined ? undefined : side.enclosing(declaration, repoId);

    return found === undefined || entry === undefined
      ? undefined
      : { side, symbol: found.symbol, entry };
  }

  private parse(located: LocatedTemplate): ParsedTemplate {
    const { side, resource } = located;
    const key = `${side.loaded.root}\n${resource.path}`;
    const cached = this.parsed.get(key);

    if (cached !== undefined) {
      return cached;
    }

    let text = '';
    const bindings = this.guarded(side.headPathOf(resource.path), (path) => {
      text = side.loaded.project
        .getFileSystem()
        .readFileSync(`${side.loaded.root}/${resource.path}`)
        .replace(/^\uFEFF/u, '');

      return this.support.readBindings(text, path);
    });
    const parsed = { bindings, text, starts: textLineStarts(text) };

    this.parsed.set(key, parsed);

    return parsed;
  }

  private inline(located: LocatedSymbol): InlineRead | undefined {
    const declaration = located.entry.declarations.find(ts.isClassDeclaration);
    const inline = declaration === undefined ? undefined : this.support.inlineTemplate(declaration);

    if (inline === undefined) {
      return undefined;
    }

    const where = `${located.symbol.filePath}: ${located.symbol.qualifiedName}`;

    if ('gap' in inline) {
      return {
        bindings: {
          ...NO_BINDINGS,
          warnings: [`${where} ${inline.gap}, so its bindings are not linked`],
        },
      };
    }

    return {
      bindings: this.guarded(`${where} inline template`, (path) =>
        this.support.readBindings(inline.text, path),
      ),
      literal: inline.literal,
    };
  }

  private guarded(path: string, read: (path: string) => TemplateBindings): TemplateBindings {
    try {
      return read(path);
    } catch (error) {
      return {
        ...NO_BINDINGS,
        warnings: [
          `${path}: the template could not be read (${errorCode(error) ?? UNKNOWN_ERROR}), so its bindings are not linked`,
        ],
      };
    }
  }
}
