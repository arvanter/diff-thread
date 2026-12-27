import { describe, expect, it } from 'vitest';
import { fileNames } from '../../../src/map/boxes/file-names.js';
import { mapByFolderChange } from '../../helpers/map-by-folder-change.js';

/** Each path with its name. */
function namesOf(...paths: string[]): Record<string, string> {
  const nameOf = fileNames(paths);

  return Object.fromEntries(paths.map((path) => [path, nameOf(path)]));
}

describe('the name of a file', () => {
  it('is the last part of its path in the folder with the most files, and has its folder elsewhere', () => {
    expect(namesOf('src/map/card.tsx', 'src/map/layout.ts', 'src/model/review.ts')).toEqual({
      'src/map/card.tsx': 'card.tsx',
      'src/map/layout.ts': 'layout.ts',
      'src/model/review.ts': 'model/review.ts',
    });
  });

  it('has its folder where another file ends the same, also in the folder with the most files', () => {
    expect(namesOf('shop/layout.tsx', 'admin/layout.tsx', 'theme.ts')).toEqual({
      'shop/layout.tsx': 'shop/layout.tsx',
      'admin/layout.tsx': 'admin/layout.tsx',
      'theme.ts': 'theme.ts',
    });
    expect(namesOf('src/a/index.ts', 'src/a/other.ts', 'src/b/index.ts')).toEqual({
      'src/a/index.ts': 'a/index.ts',
      'src/a/other.ts': 'other.ts',
      'src/b/index.ts': 'b/index.ts',
    });
  });

  it('has as many folders as it takes to tell it apart', () => {
    expect(namesOf('src/a/x/page.tsx', 'src/b/x/page.tsx', 'src/c/page.tsx')).toEqual({
      'src/a/x/page.tsx': 'a/x/page.tsx',
      'src/b/x/page.tsx': 'b/x/page.tsx',
      'src/c/page.tsx': 'c/page.tsx',
    });
  });

  it('is the whole path where another path ends with that', () => {
    expect(namesOf('x/page.tsx', 'src/x/page.tsx')).toEqual({
      'x/page.tsx': 'x/page.tsx',
      'src/x/page.tsx': 'src/x/page.tsx',
    });
  });

  it('goes by the folder with the first path, letter by letter, of two with as many files', () => {
    expect(namesOf('b/one.ts', 'a/two.ts')).toEqual({
      'b/one.ts': 'b/one.ts',
      'a/two.ts': 'two.ts',
    });
    expect(namesOf('a/two.ts', 'B/one.ts')).toEqual({
      'a/two.ts': 'a/two.ts',
      'B/one.ts': 'one.ts',
    });
  });

  it('has no folder at the top of the repository, also where another folder has the most files', () => {
    expect(namesOf('src/map/a.ts', 'src/map/b.ts', 'middleware.ts')).toEqual({
      'src/map/a.ts': 'a.ts',
      'src/map/b.ts': 'b.ts',
      'middleware.ts': 'middleware.ts',
    });
  });

  it('is the same with the paths turned around, also where two folders have as many files', () => {
    for (const paths of [
      ['a/two.ts', 'b/one.ts'],
      ['a/two.ts', 'b/one.ts', 'b/three.ts', 'c/four.ts', 'c/five.ts'],
    ]) {
      expect(namesOf(...[...paths].reverse())).toEqual(namesOf(...paths));
    }
  });

  it('is the same when a path is given twice', () => {
    expect(namesOf('src/a/pay.ts', 'src/a/pay.ts', 'src/b/log.ts', 'src/b/tax.ts')).toEqual({
      'src/a/pay.ts': 'a/pay.ts',
      'src/b/log.ts': 'log.ts',
      'src/b/tax.ts': 'tax.ts',
    });
  });

  it('goes by the folders as they are, and not as they are written out', () => {
    expect(namesOf('\u200b/one.ts', 'a/two.ts')).toEqual({
      '\u200b/one.ts': '\\u{200b}/one.ts',
      'a/two.ts': 'two.ts',
    });
  });

  it('writes out a sign that can’t be seen', () => {
    expect(namesOf('src/pay\u200b.ts')).toEqual({ 'src/pay\u200b.ts': 'pay\\u{200b}.ts' });
  });

  it('is the whole path for a file that isn’t on the map', () => {
    expect(fileNames(['src/pay.ts'])('src/other\u200b.ts')).toBe('src/other\\u{200b}.ts');
  });
});

describe('a long name', () => {
  it('loses its middle, as its start or its end can tell it apart', () => {
    expect(
      Object.values(
        namesOf(
          'web/src/components/administration/page.tsx',
          'cms/src/components/administration/page.tsx',
        ),
      ),
    ).toEqual(['web/src/componen…stration/page.tsx', 'cms/src/componen…stration/page.tsx']);
    expect(
      Object.values(
        namesOf(
          'src/administrationDashboardSettings.component.ts',
          'src/administrationDashboardSettings.service.ts',
        ),
      ),
    ).toEqual(['administrationDa…ings.component.ts', 'administrationDa…ttings.service.ts']);
  });

  it('stays whole when it has 34 letters', () => {
    const [fits, tooLong] = [`${'a'.repeat(31)}.ts`, `${'b'.repeat(32)}.ts`];

    expect(Object.values(namesOf(fits, tooLong))).toEqual([
      fits,
      `${'b'.repeat(16)}…${'b'.repeat(14)}.ts`,
    ]);
  });

  it('stays whole where another one is the same without its middle, and so does that one', () => {
    const paths = [
      'administrationDashboardOneSettingsOfTheShop.ts',
      'administrationDashboardTwoSettingsOfTheShop.ts',
    ];

    expect(Object.values(namesOf(...paths))).toEqual(paths);
  });
});

describe('the names of the files in the change that brought the map by folder', () => {
  const paths = [...new Set(mapByFolderChange().codes.map(({ filePath }) => filePath))];
  const names = namesOf(...paths);

  it('have their folder outside `map/`, which has the most files', () => {
    expect(
      paths
        .filter((path) => !path.startsWith('packages/web/src/map/'))
        .map((path) => names[path])
        .sort((left = '', right = '') => (left < right ? -1 : 1)),
    ).toEqual([
      'code/panel-actions.ts',
      'code/panel-state.ts',
      'model/folders.ts',
      'model/followed-code.ts',
      'model/map-facts.ts',
      'model/paths.ts',
      'model/review.ts',
      'src/code-text.tsx',
      'src/code-words.ts',
      'src/page-memory.ts',
    ]);
    expect(
      paths
        .filter((path) => path.startsWith('packages/web/src/map/'))
        .filter((path) => names[path] !== path.slice('packages/web/src/map/'.length)),
    ).toEqual([]);
  });

  it('are the same with the paths turned around', () => {
    expect(namesOf(...[...paths].reverse())).toEqual(names);
  });
});
