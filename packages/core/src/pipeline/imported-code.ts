import { ts } from 'ts-morph';
import { symbolIdToKey, type SymbolId } from '../types/index.js';
import { compareCodePoints } from '../util/index.js';
import { moduleSpecifierOf, type TargetSide } from './edge-targets.js';
import { codeNamed, exportsNamed, heldCode } from './exported-code.js';
import { ALL_EXPORTS, EXPORT_EQUALS, loadsIn, type Imported } from './import-requests.js';
import { passedOn } from './passed-on.js';
import { namespacePath } from './symbol-index.js';
import { isWithoutCode } from './without-code.js';

export function readOwn(side: TargetSide, fileName: string): ts.SourceFile | undefined {
  const fileSystem = side.loaded.project.getFileSystem();

  return fileSystem.fileExistsSync(fileName)
    ? ts.createSourceFile(fileName, fileSystem.readFileSync(fileName), ts.ScriptTarget.Latest, true)
    : undefined;
}

export interface ImportedCodeOptions {
  side: TargetSide;
  repoId: string;
  /**
   * Also through files that hold no reviewed code themselves (test files, and files outside the
   * program, whose exports are read without types), and to what an exported object holds.
   */
  isThorough: boolean;
}

interface Request {
  key: string;
  isByStar: boolean;
}

function isWholeFile(name: Imported): boolean {
  return name === ALL_EXPORTS || name === EXPORT_EQUALS;
}

const TYPES_FILE = /\.d(\.[cm]?)ts$/;

/** The code of the repo behind imports, through re-exports. */
export class ImportedCode {
  /** Whether something led to a file or a name that isn't there. Known only when it is thorough. */
  isLost = false;
  private readonly found = new Map<string, SymbolId>();
  private readonly answered = new Map<string, boolean>();
  private readonly open: Request[] = [];
  private readonly seen = new Set<ts.Symbol>();

  constructor(private readonly options: ImportedCodeOptions) {}

  /** Sorted by symbol key. */
  get symbols(): SymbolId[] {
    return [...this.found.entries()]
      .sort(([left], [right]) => compareCodePoints(left, right))
      .map(([, symbol]) => symbol);
  }

  /** `fileName` is a resolved path. */
  add(fileName: string, name: Imported): void {
    if (!this.follow(fileName, name, false)) {
      this.isLost = true;
    }
  }

  private follow(fileName: string, name: Imported, isByStar: boolean): boolean {
    const key = JSON.stringify([fileName, name]);
    const answer = this.answered.get(key);
    const start = this.open.findIndex((request) => request.key === key);

    if (answer !== undefined) {
      return answer;
    }

    if (start !== -1) {
      return isWholeFile(name) || this.open.slice(start + 1).some((request) => request.isByStar);
    }

    this.open.push({ key, isByStar });

    const isThere = this.visit(fileName, name);

    this.open.pop();
    this.answered.set(key, isThere);

    return isThere;
  }

  private visit(fileName: string, name: Imported): boolean {
    const { side, isThorough } = this.options;

    if (!side.isRepoPath(fileName) || (!isThorough && side.isExternalPath(fileName))) {
      return true;
    }

    const file = side.program.getSourceFile(fileName);

    if (file !== undefined) {
      return this.addExports(file, name);
    }

    const own = isThorough ? readOwn(side, fileName) : undefined;

    if (own !== undefined) {
      this.addPassedOn(own, name);
    }

    return true;
  }

  private addExports(file: ts.SourceFile, name: Imported): boolean {
    const { side, isThorough } = this.options;
    const exports = [file, this.scriptBesideTypes(file)].flatMap((each) =>
      each === undefined ? [] : exportsNamed(side, each, name),
    );

    for (const symbol of exports) {
      this.addSymbol(symbol);
    }

    if (isWholeFile(name) && isThorough) {
      this.checkStars(file, new Set());
    }

    return isWholeFile(name) || exports.length > 0;
  }

  private scriptBesideTypes({ fileName }: ts.SourceFile): ts.SourceFile | undefined {
    const { program } = this.options.side;
    const [ending, kind = ''] = TYPES_FILE.exec(fileName) ?? [];
    const start = ending === undefined ? undefined : fileName.slice(0, -ending.length);

    return start === undefined
      ? undefined
      : (program.getSourceFile(`${start}${kind}js`) ?? program.getSourceFile(`${start}${kind}jsx`));
  }

  private checkStars(file: ts.SourceFile, seen: Set<ts.SourceFile>): void {
    const { side } = this.options;

    seen.add(file);

    for (const specifier of passedOn(file).whole) {
      const resolved = this.resolve(file, specifier);
      const next = resolved === undefined ? undefined : side.program.getSourceFile(resolved);

      if (next !== undefined && side.isRepoPath(next.fileName) && !seen.has(next)) {
        this.checkStars(next, seen);
      }
    }
  }

  private addPassedOn(file: ts.SourceFile, name: Imported): void {
    const { named, whole } = passedOn(file);
    const isWhole = isWholeFile(name);
    const asked = named.filter(
      (entry) => isWhole || entry.name === name || entry.name === EXPORT_EQUALS,
    );

    for (const { specifier, imported } of asked) {
      this.addFrom(file, specifier, imported);
    }

    if (asked.length === 0 || isWhole) {
      for (const specifier of whole) {
        const resolved = this.resolve(file, specifier);

        if (resolved !== undefined) {
          this.follow(resolved, name, true);
        }
      }
    }

    if (!ts.isExternalModule(file)) {
      this.addLoaded(file, loadsIn(file).whole);
    }
  }

  private addFrom(file: ts.SourceFile, specifier: string, name: Imported): void {
    const resolved = this.resolve(file, specifier);

    if (resolved !== undefined) {
      this.add(resolved, name);
    }
  }

  private addLoaded(file: ts.SourceFile, specifiers: readonly string[]): void {
    for (const specifier of specifiers) {
      this.addFrom(file, specifier, ALL_EXPORTS);
    }
  }

  private resolve(file: ts.SourceFile, specifier: string): string | undefined {
    const { side } = this.options;
    const resolved = side.loaded.resolveModule(file, specifier);

    if (resolved === undefined && !isWithoutCode(side, file, specifier)) {
      this.isLost = true;
    }

    return resolved;
  }

  private addSymbol(symbol: ts.Symbol): void {
    if (this.seen.has(symbol)) {
      return;
    }

    this.seen.add(symbol);

    const { declarations, brokenAt } = codeNamed(this.options.side, symbol);

    if (brokenAt !== undefined) {
      this.addBroken(brokenAt);
    }

    for (const declaration of declarations) {
      this.addDeclaration(declaration);
    }
  }

  private addBroken(name: ts.Declaration): void {
    const { side } = this.options;
    const file = name.getSourceFile();
    const specifier = moduleSpecifierOf(name);

    if (!side.isRepoPath(file.fileName)) {
      return;
    }

    if (specifier === undefined || !ts.isStringLiteralLike(specifier)) {
      this.isLost = true;

      return;
    }

    const resolved = this.resolve(file, specifier.text);

    if (resolved !== undefined && side.program.getSourceFile(resolved) !== undefined) {
      this.isLost = true;
    } else if (resolved !== undefined) {
      this.add(resolved, ALL_EXPORTS);
    }
  }

  private addDeclaration(declaration: ts.Declaration): void {
    const { side, isThorough } = this.options;
    const file = declaration.getSourceFile();

    if (ts.isSourceFile(declaration)) {
      this.follow(declaration.fileName, ALL_EXPORTS, false);

      return;
    }

    if (!side.isExternal(file)) {
      this.addOwn(declaration);
    }

    if (isThorough && side.isRepoPath(file.fileName)) {
      const { symbols, specifiers } = heldCode(side, declaration);

      for (const symbol of symbols) {
        this.addSymbol(symbol);
      }

      this.addLoaded(file, specifiers);
    }
  }

  private addOwn(declaration: ts.Declaration): void {
    const { side, repoId } = this.options;
    const path = side.repoPath(declaration.getSourceFile());
    const symbol =
      ts.isModuleDeclaration(declaration) && path !== undefined
        ? { repoId, filePath: side.headPathOf(path), qualifiedName: namespacePath(declaration) }
        : side.enclosing(declaration, repoId)?.symbol;

    if (symbol !== undefined) {
      this.found.set(symbolIdToKey(symbol), symbol);
    }
  }
}
