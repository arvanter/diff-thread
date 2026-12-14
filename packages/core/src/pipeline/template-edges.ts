import { ts } from 'ts-morph';
import {
  EdgeKind,
  SymbolKind,
  UnresolvedReason,
  symbolIdToKey,
  type Edge,
  type SymbolId,
} from '../types/index.js';
import { compareCodePoints, errorCode, UNKNOWN_ERROR } from '../util/index.js';
import { memberTarget, type TargetSide } from './edge-targets.js';
import type { Caller } from './reference-search.js';
import {
  nameKey,
  ResourceRole,
  type LinkedResource,
  type LinkedResources,
  type ResourceSymbol,
} from './resource-owners.js';
import type { Side } from './side.js';
import {
  isTemplate,
  targetEdge,
  uniqueSortedEdges,
  type Located,
  type LocatedSymbol,
  type LocatedTemplate,
} from './symbol-walk.js';

export const TemplateAccess = { call: 'call', read: 'read', write: 'write' } as const;

export type TemplateAccess = (typeof TemplateAccess)[keyof typeof TemplateAccess];

export interface TemplateFact {
  /** A member of the class using the template, named through the implicit or `this` receiver. */
  member: string;
  access: TemplateAccess;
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

export type InlineTemplate = { text: string } | { gap: string };

export interface TemplateSupport {
  readBindings: (text: string, path: string) => TemplateBindings;
  inlineTemplate: (declaration: ts.ClassDeclaration) => InlineTemplate | undefined;
}

interface SideLinks {
  bySymbol: Map<string, LinkedResource>;
  byUser: Map<string, LinkedResource[]>;
}

function sideLinks(resources: readonly LinkedResource[]): SideLinks {
  const links: SideLinks = { bySymbol: new Map(), byUser: new Map() };

  for (const resource of resources) {
    const key = nameKey(resource.symbol);

    if (!links.bySymbol.has(key)) {
      links.bySymbol.set(key, resource);
    }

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

function factEdges(owner: LocatedSymbol, facts: readonly TemplateFact[], from: SymbolId): Edge[] {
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
    const hint = `${who}: ${hintOf(fact)}`;

    return targetEdge(from, { kind, target, hint }) ?? [];
  });
}

function referenceEdge(from: SymbolId, to: SymbolId): Edge {
  return { resolved: true, from, to, kind: EdgeKind.reference };
}

const NO_BINDINGS: TemplateBindings = { facts: [], pipes: [], tags: [], warnings: [] };

export class TemplateLinks {
  private readonly links: ReadonlyMap<TargetSide, SideLinks>;
  private readonly parsed = new Map<string, TemplateBindings>();
  private readonly walks = new Map<string, readonly Edge[]>();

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
    const resource = this.links.get(side)?.bySymbol.get(nameKey(symbol));

    return resource === undefined ? undefined : { side, symbol, resource };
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
    const resource = isTemplate(located) ? located.resource.path : '';
    const key = `${located.side.loaded.root}\n${resource}\n${symbolIdToKey(located.symbol)}`;
    const cached = this.walks.get(key);

    if (cached !== undefined) {
      return cached;
    }

    const edges = uniqueSortedEdges(
      isTemplate(located) ? this.templateEdges(located) : this.classEdges(located),
    );

    this.walks.set(key, edges);

    return edges;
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

  private bindingsOf(located: Located): TemplateBindings {
    if (isTemplate(located)) {
      return located.resource.kind === ResourceRole.template ? this.parse(located) : NO_BINDINGS;
    }

    return this.inlineBindings(located) ?? NO_BINDINGS;
  }

  private templateEdges(located: LocatedTemplate): Edge[] {
    const { side, symbol, resource } = located;
    const owners = resource.users.flatMap((user) => this.classAt(side, user, symbol.repoId) ?? []);
    const { facts } = this.bindingsOf(located);

    return owners.flatMap((owner) => [
      ...factEdges(owner, facts, symbol),
      ...(resource.shared ? [referenceEdge(symbol, owner.symbol)] : []),
    ]);
  }

  private classEdges(located: LocatedSymbol): Edge[] {
    if (located.entry.kind !== SymbolKind.class) {
      return [];
    }

    const resources = this.resourcesOf(located).filter((resource) => !resource.shared);
    const inline = this.inlineBindings(located);

    return [
      ...resources.map((resource) =>
        referenceEdge(located.symbol, { repoId: located.symbol.repoId, ...resource.symbol }),
      ),
      ...(inline === undefined ? [] : factEdges(located, inline.facts, located.symbol)),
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

  private resourcesOf(located: LocatedSymbol): LinkedResource[] {
    const file = located.entry.declarations[0]?.getSourceFile();
    const path = file === undefined ? undefined : located.side.repoPath(file);
    const user = { filePath: path ?? '', qualifiedName: located.entry.qualifiedName };

    return path === undefined
      ? []
      : (this.links.get(located.side)?.byUser.get(nameKey(user)) ?? []);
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

  private parse(located: LocatedTemplate): TemplateBindings {
    const { side, resource } = located;
    const key = `${side.loaded.root}\n${resource.path}`;
    const cached = this.parsed.get(key);

    if (cached !== undefined) {
      return cached;
    }

    const bindings = this.guarded(side.headPathOf(resource.path), (path) =>
      this.support.readBindings(
        side.loaded.project.getFileSystem().readFileSync(`${side.loaded.root}/${resource.path}`),
        path,
      ),
    );

    this.parsed.set(key, bindings);

    return bindings;
  }

  private inlineBindings(located: LocatedSymbol): TemplateBindings | undefined {
    const declaration = located.entry.declarations.find(ts.isClassDeclaration);
    const inline = declaration === undefined ? undefined : this.support.inlineTemplate(declaration);

    if (inline === undefined) {
      return undefined;
    }

    const where = `${located.symbol.filePath}: ${located.symbol.qualifiedName}`;

    return 'gap' in inline
      ? { ...NO_BINDINGS, warnings: [`${where} ${inline.gap}, so its bindings are not linked`] }
      : this.guarded(`${where} inline template`, (path) =>
          this.support.readBindings(inline.text, path),
        );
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
