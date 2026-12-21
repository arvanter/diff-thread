import { structuredPatch } from 'diff';
import { Project, ts } from 'ts-morph';
import type { LoadedProjects, LoadedSide } from '../../src/pipeline/index.js';
import { isScriptFile } from '../../src/pipeline/file-rules.js';
import type { DiffHunk, FileDiff, FileDiffStatus } from '../../src/types/index.js';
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
}

interface SideOptions {
  outside: readonly string[];
  compilerOptions: ts.CompilerOptions;
}

const NO_NEWLINE = '\\ No newline at end of file';

function loadSide(root: string, files: Files, options: SideOptions): LoadedSide {
  const { outside } = options;
  const project = new Project({
    useInMemoryFileSystem: true,
    compilerOptions: { strict: true, ...options.compilerOptions },
  });

  for (const [path, text] of Object.entries(files)) {
    project.createSourceFile(`${root}/${path}`, text);
  }

  project.saveSync();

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
    resolveModule: (file, specifier) =>
      ts.resolveModuleName(specifier, file.fileName, project.getCompilerOptions(), host)
        .resolvedModule?.resolvedFileName,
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
    return 'added';
  }

  if (pair.after === undefined) {
    return 'deleted';
  }

  return pair.oldPath === pair.newPath ? 'modified' : 'renamed';
}

function fileDiff(oldPath: string, newPath: string, change: InMemoryChange): FileDiff | undefined {
  const before = change.base[oldPath];
  const after = change.head[newPath];
  const status = statusOf({ oldPath, newPath, before, after });
  const hunks = hunksOf(status === 'deleted' ? oldPath : newPath, before ?? '', after ?? '');

  if (hunks.length === 0 && status !== 'renamed') {
    return undefined;
  }

  return { repoId: 'repo', oldPath, newPath, status, binary: false, hunks };
}

/** Base and head programs held in memory, and the diff between them, for stage tests without git. */
export function inMemoryChange(change: InMemoryChange): {
  projects: LoadedProjects;
  files: FileDiff[];
} {
  const renames = change.renames ?? {};
  const renamedTo = new Set(Object.values(renames));
  const pairs: [string, string][] = [
    ...Object.keys(change.base).map((path): [string, string] => [path, renames[path] ?? path]),
    ...Object.keys(change.head)
      .filter((path) => change.base[path] === undefined && !renamedTo.has(path))
      .map((path): [string, string] => [path, path]),
  ];
  const sideOptions = {
    outside: change.outsideProject ?? [],
    compilerOptions: change.compilerOptions ?? {},
  };

  return {
    projects: {
      project: 'tsconfig.json',
      base: loadSide('/base', change.base, sideOptions),
      head: loadSide('/head', change.head, sideOptions),
      warnings: [],
    },
    files: pairs
      .sort(([leftPath], [rightPath]) => compareCodePoints(leftPath, rightPath))
      .flatMap(([oldPath, newPath]) => fileDiff(oldPath, newPath, change) ?? []),
  };
}
