import { findWithExactCase } from '../util/index.js';
import type { LoadedSide } from './load-projects.js';

function baseName(entry: string): string {
  return entry.slice(Math.max(entry.lastIndexOf('/'), entry.lastIndexOf('\\')) + 1);
}

/** The files of one side of the change as they are stored, whatever the file system takes for the same name. */
export class StoredFiles {
  private readonly listings = new Map<string, string[]>();

  constructor(private readonly side: Pick<LoadedSide, 'project' | 'root'>) {}

  /** The stored form of a path from the root of the repository; undefined when no file has it. */
  find(path: string): string | undefined {
    const { project, root } = this.side;
    const found = findWithExactCase(root, path, (dir) => this.listDirectory(dir));

    return found !== undefined && project.getFileSystem().fileExistsSync(`${root}/${found}`)
      ? found
      : undefined;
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
}
