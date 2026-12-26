import { compareTexts, lookupBy, uniqueBy } from '../../model/collections.js';
import { visible } from '../../text/visible.js';
import { cutMiddle } from '../fit-text.js';
import { LONGEST_NAME } from './group-text.js';

/** The whole path for a file that isn't on the map. */
export type FileNameOf = (path: string) => string;

function folderPathOf(path: string): string {
  return path.split('/').slice(0, -1).join('/');
}

function folderWithMostFiles(paths: readonly string[]): string | undefined {
  const folders = paths.map(folderPathOf);
  const filesIn = lookupBy(folders, (folder) => folder);
  const [most] = uniqueBy(folders, (folder) => folder).sort(
    (left, right) => filesIn(right).length - filesIn(left).length || compareTexts(left, right),
  );

  return most;
}

function endingsOf(path: string): string[] {
  const parts = path.split('/');

  return parts.map((_, index) => parts.slice(-1 - index).join('/'));
}

/**
 * The last part of each path, and as many folders before it as tell it apart from all others. A
 * file outside the folder that has the most files always shows its own folder too, if it is in one.
 * A long name loses its middle, unless another one would then be the same.
 */
export function fileNames(paths: readonly string[]): FileNameOf {
  const files = uniqueBy(paths, (path) => path).map((path) => ({ path, shown: visible(path) }));
  const main = folderWithMostFiles(files.map(({ path }) => path));
  const withEnding = lookupBy(
    files.flatMap(({ shown }) => endingsOf(shown)),
    (ending) => ending,
  );
  const named = files.map(({ path, shown }) => {
    const name = endingsOf(shown)
      .slice(folderPathOf(path) === main ? 0 : 1)
      .find((ending) => withEnding(ending).length === 1);

    return { path, name: name ?? shown, cut: cutMiddle(name ?? shown, LONGEST_NAME) };
  });
  const withCut = lookupBy(named, ({ cut }) => cut);
  const names = new Map(
    named.map(({ path, name, cut }) => [path, withCut(cut).length === 1 ? cut : name]),
  );

  return (path) => names.get(path) ?? visible(path);
}
