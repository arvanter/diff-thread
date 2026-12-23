/**
 * An import in an added or modified test file that could not be followed to
 * its end, so what it brings in is not known: the file is not there, its path
 * is worked out while running, or a re-export on the way is broken.
 */
export interface UnresolvedTestImport {
  repoId: string;
  /** The test file, on head: repo-relative, with forward slashes. */
  filePath: string;
  /** The path as written, or the whole call when it is worked out while running: `import(name)`. */
  specifier: string;
}
