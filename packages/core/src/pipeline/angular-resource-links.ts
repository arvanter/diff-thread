import { posix } from 'node:path';
import { ts } from 'ts-morph';
import { compareCodePoints, errorCode, findWithExactCase, UNKNOWN_ERROR } from '../util/index.js';
import type { LoadedSide } from './load-projects.js';
import { nextTurn } from './next-turn.js';
import {
  compareLinks,
  ResourceRole,
  type ResourceLink,
  type ResourceLinkReader,
  type ResourceLinks,
} from './resource-owners.js';
import { isScriptFile } from './file-rules.js';
import { compareSpans, declarationName, scriptSourceFile } from './symbol-index.js';
import type { InlineTemplate } from './template-edges.js';

interface ComponentImports {
  names: Set<string>;
  namespaces: Set<string>;
}

interface Owner {
  filePath: string;
  name: string;
  file: ts.SourceFile;
}

const ANGULAR_CORE = '@angular/core';

const COMPONENT = 'Component';

const DECORATOR = '@Component';

const STYLE_URLS = 'styleUrls';

const TEMPLATE = 'template';

const GapReason = {
  optionsNotObject: 'the options are not an object literal',
  spread: 'a spread in the options, which can set or replace links',
  computedKey: 'a computed property name',
  notString: 'not a string literal',
  notArray: 'not an array literal',
  notRelative: 'not relative to the class file',
  outsideRepository: 'outside the repository',
  scriptFile: 'a script file',
  notFound: 'not found',
  unreadable: 'could not be read',
} as const;

type GapReason = (typeof GapReason)[keyof typeof GapReason];

const ROLES: ReadonlyMap<string, ResourceRole> = new Map([
  ['templateUrl', ResourceRole.template],
  ['styleUrl', ResourceRole.styles],
  [STYLE_URLS, ResourceRole.styles],
]);

const CHUNK_SIZE = 50;

const MAX_VALUE_LENGTH = 80;

function addBindings(bindings: ts.NamedImportBindings, imports: ComponentImports): void {
  if (ts.isNamespaceImport(bindings)) {
    imports.namespaces.add(bindings.name.text);

    return;
  }

  for (const element of bindings.elements) {
    if (!element.isTypeOnly && (element.propertyName ?? element.name).text === COMPONENT) {
      imports.names.add(element.name.text);
    }
  }
}

function componentImports(file: ts.SourceFile): ComponentImports {
  const imports: ComponentImports = { names: new Set(), namespaces: new Set() };

  for (const statement of file.statements) {
    const fromAngular =
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === ANGULAR_CORE;
    const clause = fromAngular ? statement.importClause : undefined;

    if (clause?.namedBindings !== undefined && clause.phaseModifier !== ts.SyntaxKind.TypeKeyword) {
      addBindings(clause.namedBindings, imports);
    }
  }

  return imports;
}

function componentCall(
  decorator: ts.Decorator,
  imports: ComponentImports,
): ts.CallExpression | undefined {
  const call = decorator.expression;

  if (!ts.isCallExpression(call)) {
    return undefined;
  }

  const callee = call.expression;
  const named = ts.isIdentifier(callee) && imports.names.has(callee.text);
  const namespaced =
    ts.isPropertyAccessExpression(callee) &&
    ts.isIdentifier(callee.expression) &&
    imports.namespaces.has(callee.expression.text) &&
    callee.name.text === COMPONENT;

  return named || namespaced ? call : undefined;
}

function keyOf(property: ts.ObjectLiteralElementLike): string | { reason: GapReason } {
  const { name } = property;

  if (name === undefined) {
    return { reason: GapReason.spread };
  }

  if (ts.isComputedPropertyName(name)) {
    return { reason: GapReason.computedKey };
  }

  return ts.isIdentifier(name) || ts.isStringLiteralLike(name) ? name.text : '';
}

function unwrap(node: ts.Node): ts.Node {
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

function shown(text: string): string {
  // eslint-disable-next-line @typescript-eslint/no-misused-spread -- code points keep surrogate pairs whole when shortening; Intl.Segmenter depends on the runtime's ICU data
  const characters = [...text.replace(/\s+/g, ' ')];
  const value =
    characters.length > MAX_VALUE_LENGTH
      ? `${characters.slice(0, MAX_VALUE_LENGTH - 1).join('')}…`
      : characters.join('');

  return value.includes('`') ? `\`\` ${value} \`\`` : `\`${value}\``;
}

function baseName(entry: string): string {
  return entry.slice(Math.max(entry.lastIndexOf('/'), entry.lastIndexOf('\\')) + 1);
}

class SideReader {
  private readonly links = new Map<string, ResourceLink>();
  private readonly gaps = new Set<string>();
  private readonly listings = new Map<string, string[]>();

  constructor(
    private readonly side: LoadedSide,
    private readonly headPathOf: (path: string) => string,
  ) {}

  readFile(filePath: string): void {
    const file = scriptSourceFile(this.side, filePath);

    if (file === undefined) {
      return;
    }

    const imports = componentImports(file);

    for (const statement of file.statements.filter(ts.isClassDeclaration)) {
      const name = declarationName(statement);

      if (name !== undefined) {
        this.readClass({ filePath, name, file }, ts.getDecorators(statement) ?? [], imports);
      }
    }
  }

  result(): ResourceLinks {
    return {
      links: [...this.links.values()]
        .map((link) => ({ ...link, entries: [...link.entries].sort(compareSpans) }))
        .sort(compareLinks),
      gaps: [...this.gaps].sort(compareCodePoints),
    };
  }

  private readClass(
    owner: Owner,
    decorators: readonly ts.Decorator[],
    imports: ComponentImports,
  ): void {
    for (const decorator of decorators) {
      const call = componentCall(decorator, imports);

      if (call !== undefined) {
        this.readOptions(owner, call);
      }
    }
  }

  private readOptions(owner: Owner, call: ts.CallExpression): void {
    const [options] = call.arguments;

    if (options === undefined || !ts.isObjectLiteralExpression(options)) {
      this.gap(owner, { subject: DECORATOR, node: options ?? call }, GapReason.optionsNotObject);

      return;
    }

    const latest = new Map<string, ts.ObjectLiteralElementLike>();

    for (const property of options.properties) {
      const key = keyOf(property);

      if (typeof key !== 'string') {
        this.gap(owner, { subject: DECORATOR, node: property }, key.reason);
      } else if (ROLES.has(key)) {
        latest.set(key, property);
      }
    }

    latest.forEach((property, key) => {
      this.readProperty(owner, key, property);
    });
  }

  private readProperty(owner: Owner, key: string, property: ts.ObjectLiteralElementLike): void {
    const role = ROLES.get(key);

    if (role === undefined) {
      return;
    }

    const value = unwrap(ts.isPropertyAssignment(property) ? property.initializer : property);

    if (key !== STYLE_URLS) {
      this.readPath(owner, { key, role }, value);
    } else if (ts.isArrayLiteralExpression(value)) {
      value.elements.forEach((element) => {
        this.readPath(owner, { key, role }, unwrap(element));
      });
    } else {
      this.gap(owner, { subject: key, node: value }, GapReason.notArray);
    }
  }

  private readPath(owner: Owner, at: { key: string; role: ResourceRole }, value: ts.Node): void {
    if (!ts.isStringLiteralLike(value)) {
      this.gap(owner, { subject: at.key, node: value }, GapReason.notString);

      return;
    }

    const resolved = this.resolve(owner.filePath, value.text);

    if ('reason' in resolved) {
      this.gap(owner, { subject: at.key, node: value }, resolved.reason);

      return;
    }

    const link = {
      owner: { filePath: owner.filePath, name: owner.name },
      role: at.role,
      path: resolved.path,
    };
    const key = JSON.stringify(link);
    const entry = { start: value.getStart(owner.file), end: value.getEnd() };
    const known = this.links.get(key);

    if (known === undefined) {
      this.links.set(key, { ...link, entries: [entry] });
    } else {
      known.entries.push(entry);
    }
  }

  private resolve(classFile: string, raw: string): { path: string } | { reason: string } {
    if (raw.startsWith('/')) {
      return { reason: GapReason.notRelative };
    }

    const path = posix.normalize(posix.join(posix.dirname(classFile), raw));

    if (path === '..' || path.startsWith('../')) {
      return { reason: GapReason.outsideRepository };
    }

    if (isScriptFile(path)) {
      return { reason: GapReason.scriptFile };
    }

    try {
      const stored = this.storedPath(path);

      return stored === undefined ? { reason: GapReason.notFound } : { path: stored };
    } catch (error) {
      return { reason: `${GapReason.unreadable} (${errorCode(error) ?? UNKNOWN_ERROR})` };
    }
  }

  private storedPath(path: string): string | undefined {
    const found = findWithExactCase(this.side.root, path, (dir) => this.listDirectory(dir));
    const isFile =
      found !== undefined &&
      this.side.project.getFileSystem().fileExistsSync(`${this.side.root}/${found}`);

    return isFile ? found : undefined;
  }

  private listDirectory(dir: string): string[] {
    const cached = this.listings.get(dir);

    if (cached !== undefined) {
      return cached;
    }

    const names = this.side.project
      .getFileSystem()
      .readDirSync(dir)
      .map((entry) => baseName(entry.name));

    this.listings.set(dir, names);

    return names;
  }

  private gap(owner: Owner, at: { subject: string; node: ts.Node }, reason: string): void {
    const value = shown(at.node.getText(owner.file));

    this.gaps.add(
      `${this.headPathOf(owner.filePath)}: ${owner.name} ${at.subject} ${value}: ${reason}`,
    );
  }
}

function inlineTemplateProperty(
  declaration: ts.ClassDeclaration,
): ts.ObjectLiteralElementLike | undefined {
  const imports = componentImports(declaration.getSourceFile());
  let found: ts.ObjectLiteralElementLike | undefined;

  for (const decorator of ts.getDecorators(declaration) ?? []) {
    const [options] = componentCall(decorator, imports)?.arguments ?? [];

    if (options !== undefined && ts.isObjectLiteralExpression(options)) {
      found = options.properties.filter((property) => keyOf(property) === TEMPLATE).at(-1) ?? found;
    }
  }

  return found;
}

/**
 * The inline `template:` of a class decorated with Angular's `@Component`,
 * read as `templateUrl` is; a value that is not a string literal is a gap.
 */
export function readInlineTemplate(declaration: ts.ClassDeclaration): InlineTemplate | undefined {
  const property = inlineTemplateProperty(declaration);

  if (property === undefined) {
    return undefined;
  }

  const value = unwrap(ts.isPropertyAssignment(property) ? property.initializer : property);

  return ts.isStringLiteralLike(value)
    ? { text: value.text, literal: value }
    : { gap: `${TEMPLATE} ${shown(value.getText())}: ${GapReason.notString}` };
}

export const readAngularResourceLinks: ResourceLinkReader = async (side, options = {}) => {
  const reader = new SideReader(side, options.headPathOf ?? ((path) => path));

  options.signal?.throwIfAborted();

  for (let start = 0; start < side.projectFiles.length; start += CHUNK_SIZE) {
    if (start > 0) {
      await nextTurn();
      options.signal?.throwIfAborted();
    }

    side.projectFiles.slice(start, start + CHUNK_SIZE).forEach((path) => {
      reader.readFile(path);
    });
  }

  return reader.result();
};
