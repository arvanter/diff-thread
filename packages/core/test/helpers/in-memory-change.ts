import { structuredPatch } from 'diff';
import { InMemoryFileSystemHost, Project, ts } from 'ts-morph';
import type { LoadedProjects, LoadedSide } from '../../src/pipeline/index.js';
import { isScriptFile } from '../../src/pipeline/file-rules.js';
import { FileDiffStatus, type DiffHunk, type FileDiff } from '../../src/types/index.js';
import { compareCodePoints } from '../../src/util/index.js';

export type Files = Readonly<Record<string, string>>;

export interface InMemoryChange {
  base: Files;
  head: Files;
  /** Base path → head path. */
  renames?: Readonly<Record<string, string>>;
  /** Paths left out of both programs, as files outside the tsconfig are. */
  outsideProject?: readonly string[];
  /** Added to `strict: true` on both sides. */
  compilerOptions?: ts.CompilerOptions;
  /** Finds files whatever the case of their letters, as on macOS and Windows. */
  ignoresCase?: boolean;
}

/** A file whose text starts with this is there, and fails with `EACCES` when read. */
export const UNREADABLE = '\u0000unreadable\u0000';

interface SideOptions {
  outside: readonly string[];
  compilerOptions: ts.CompilerOptions;
  ignoresCase: boolean;
}

class FileSystem extends InMemoryFileSystemHost {
  readonly #ignoresCase: boolean;

  constructor(ignoresCase: boolean) {
    super();
    this.#ignoresCase = ignoresCase;
  }

  override isCaseSensitive(): boolean {
    return !this.#ignoresCase;
  }

  isStoredAs(path: string): boolean {
    return super.fileExistsSync(path);
  }

  override fileExistsSync(path: string): boolean {
    const cut = path.lastIndexOf('/');
    const [folder, name] = [path.slice(0, cut), path.slice(cut + 1).toLowerCase()];

    return (
      super.fileExistsSync(path) ||
      (this.#ignoresCase &&
        super.directoryExistsSync(folder) &&
        super
          .readDirSync(folder)
          .some((entry) => entry.isFile && entry.name.toLowerCase().endsWith(`/${name}`)))
    );
  }

  override readFileSync(path: string, encoding?: string): string {
    const text = super.readFileSync(path, encoding);

    if (text.startsWith(UNREADABLE)) {
      throw Object.assign(new Error(`EACCES: permission denied, open '${path}'`), {
        code: 'EACCES',
      });
    }

    return text;
  }
}

const NO_NEWLINE = '\\ No newline at end of file';

function loadSide(root: string, files: Files, options: SideOptions): LoadedSide {
  const { outside } = options;
  const fileSystem = new FileSystem(options.ignoresCase);
  const project = new Project({
    fileSystem,
    compilerOptions: { strict: true, ...options.compilerOptions },
  });

  for (const [path, text] of Object.entries(files)) {
    project.createSourceFile(`${root}/${path}`, text);
  }

  project.saveSync();

  for (const path of outside.filter(isScriptFile)) {
    project.getSourceFile(`${root}/${path}`)?.forget();
  }

  const projectFiles = Object.keys(files)
    .filter((path) => isScriptFile(path) && !outside.includes(path))
    .sort(compareCodePoints);

  const host = project.getModuleResolutionHost();

  return {
    project,
    root,
    projectFiles,
    resolvedImport: (containingFile, specifier) =>
      ts.resolveModuleName(specifier, containingFile, project.getCompilerOptions(), host)
        .resolvedModule?.resolvedFileName,
    resolveModule: (file, specifier) => {
      const resolved = ts.resolveModuleName(
        specifier,
        file.fileName,
        project.getCompilerOptions(),
        host,
      ).resolvedModule?.resolvedFileName;

      return resolved !== undefined && fileSystem.isStoredAs(resolved) ? resolved : undefined;
    },
  };
}

function hunksOf(path: string, before: string, after: string): DiffHunk[] {
  const patch = structuredPatch(path, path, before, after, '', '', { context: 3 });

  return patch.hunks.map((hunk) => {
    const lines: string[] = [];
    const flags = { oldNoNewlineAtEnd: false, newNoNewlineAtEnd: false };

    for (const line of hunk.lines) {
      if (line !== NO_NEWLINE) {
        lines.push(line);
      } else if (lines[lines.length - 1]?.startsWith('+') === true) {
        flags.newNoNewlineAtEnd = true;
      } else {
        flags.oldNoNewlineAtEnd = true;
      }
    }

    return {
      repoId: 'repo',
      filePath: path,
      oldStart: hunk.oldStart,
      oldLines: hunk.oldLines,
      newStart: hunk.newStart,
      newLines: hunk.newLines,
      lines,
      ...flags,
    };
  });
}

function statusOf(pair: {
  oldPath: string;
  newPath: string;
  before: string | undefined;
  after: string | undefined;
}): FileDiffStatus {
  if (pair.before === undefined) {
    return FileDiffStatus.added;
  }

  if (pair.after === undefined) {
    return FileDiffStatus.deleted;
  }

  return pair.oldPath === pair.newPath ? FileDiffStatus.modified : FileDiffStatus.renamed;
}

interface PathPair {
  oldPath: string;
  newPath: string;
  isNew: boolean;
  /** Deleted, though another file was renamed to its path. */
  isReplaced: boolean;
}

function fileDiff(
  { oldPath, newPath, isNew, isReplaced }: PathPair,
  change: Pick<InMemoryChange, 'base' | 'head'>,
): FileDiff | undefined {
  const before = isNew ? undefined : change.base[oldPath];
  const after = isReplaced ? undefined : change.head[newPath];
  const status = statusOf({ oldPath, newPath, before, after });
  const path = status === FileDiffStatus.deleted ? oldPath : newPath;
  const hunks = hunksOf(path, before ?? '', after ?? '');

  if (hunks.length === 0 && status !== FileDiffStatus.renamed) {
    return undefined;
  }

  return { repoId: 'repo', oldPath, newPath, status, binary: false, hunks };
}

/** The diff between two sides held in memory. */
export function changedFiles(
  change: Pick<InMemoryChange, 'base' | 'head' | 'renames'>,
): FileDiff[] {
  const renames = change.renames ?? {};
  const renamedTo = new Set(Object.values(renames));
  const isRenamedAway = (path: string): boolean => renames[path] !== undefined;
  const pairs: PathPair[] = [
    ...Object.keys(change.base).map((path) => ({
      oldPath: path,
      newPath: renames[path] ?? path,
      isNew: false,
      isReplaced: !isRenamedAway(path) && renamedTo.has(path),
    })),
    ...Object.keys(change.head)
      .filter((path) => !renamedTo.has(path))
      .filter((path) => change.base[path] === undefined || isRenamedAway(path))
      .map((path) => ({ oldPath: path, newPath: path, isNew: true, isReplaced: false })),
  ];

  return pairs
    .sort((left, right) => compareCodePoints(left.oldPath, right.oldPath))
    .flatMap((pair) => fileDiff(pair, change) ?? []);
}

/** Base and head programs held in memory, and the diff between them, for stage tests without git. */
export function inMemoryChange(change: InMemoryChange): {
  projects: LoadedProjects;
  files: FileDiff[];
} {
  const sideOptions = {
    outside: change.outsideProject ?? [],
    compilerOptions: change.compilerOptions ?? {},
    ignoresCase: change.ignoresCase ?? false,
  };

  return {
    projects: {
      project: 'tsconfig.json',
      base: loadSide('/base', change.base, sideOptions),
      head: loadSide('/head', change.head, sideOptions),
      warnings: [],
    },
    files: changedFiles(change),
  };
}
