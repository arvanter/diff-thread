import { FactKind, MechanicalReason } from '@diffthread/core/types';
import { describe, expect, it } from 'vitest';
import type { Folder, FolderUse } from '../../src/model/folders.js';
import {
  folderHeights,
  folderTitle,
  otherCodeIn,
  textOfUse as useText,
} from '../../src/map/folder-text.js';
import { reviewOf } from '../../src/model/review.js';
import {
  REPO,
  fullStep,
  modified,
  packageOf,
  story,
  symbolAt,
  symbolIn,
} from '../helpers/review-package.js';

const LONG =
  'packages/storefront/src/features/checkout/components/payment-methods/credit-card-form/fields';

function folder(parts: Partial<Folder>): Folder {
  return {
    id: 'folder-0',
    path: 'src/pay',
    hasFoldersInside: false,
    cards: [],
    pieces: [],
    lines: { added: 0, removed: 0 },
    warnings: [],
    uses: [],
    ...parts,
  };
}

function useOf(path: string, count: number, isOldUse = false): FolderUse {
  return {
    from: folder({}),
    to: folder({ path }),
    links: Array.from({ length: count }, () => ({
      from: { symbol: symbolAt('a.ts', 'a'), place: { filePath: 'a.ts', isOldCode: false } },
      to: { symbol: symbolAt('b.ts', 'b'), place: { filePath: 'b.ts', isOldCode: false } },
      places: [],
      isOldUse,
    })),
    isOldUse,
  };
}

describe('the title of a folder', () => {
  it('is its path, on two lines at most, which keep the end', () => {
    expect(folderTitle(folder({}))).toEqual({ lines: ['src/pay'], whole: 'src/pay' });
    expect(folderTitle(folder({ path: 'packages/core/src/pipeline/angular' })).lines).toEqual([
      'packages/core/src/pipeline/',
      'angular',
    ]);

    const { lines, whole } = folderTitle(folder({ path: LONG }));

    expect(whole).toBe(LONG);
    expect(lines).toEqual(['…ut/components/payment-methods/', 'credit-card-form/fields']);
  });

  it('says that a folder with folders of its own has only the files next to them', () => {
    expect(folderTitle(folder({ hasFoldersInside: true })).part).toBe('files directly in');
    expect(folderTitle(folder({ path: '', hasFoldersInside: true }))).toEqual({
      part: 'files directly in',
      lines: ['the top folder'],
      whole: 'the top folder',
    });
  });
});

describe('a link to another folder', () => {
  it('has the number of links', () => {
    expect(useText(useOf('src/log', 1))).toEqual({
      verb: 'Uses',
      path: { shown: 'src/log', whole: 'src/log' },
      count: '1 link',
    });
    expect(useText(useOf('', 1200))).toMatchObject({
      path: { shown: 'the top folder' },
      count: '1,200 links',
    });
  });

  it('says that only the old code had it', () => {
    expect(useText(useOf('src/log', 2, true))).toMatchObject({
      verb: 'Used',
      count: '2 old links',
    });
  });

  it.each([
    { count: 7, isOld: false },
    { count: 12_000, isOld: true },
  ])('fits in its row with a long path and $count links', ({ count, isOld }) => {
    const { verb, path, count: words } = useText(useOf(LONG, count, isOld));

    expect(path.shown.startsWith('…')).toBe(true);
    expect(path.shown.length).toBeGreaterThan(12);
    expect(`${verb} ${path.shown}: ${words}`.length).toBeLessThanOrEqual(38);
  });
});

describe('the height of a folder’s box', () => {
  it('has room for every line of its title, for its size, its warnings and its links', () => {
    const plain = folderHeights(folder({}));
    const full = folderHeights(
      folder({
        path: LONG,
        hasFoldersInside: true,
        warnings: [{ kind: FactKind.gap, cards: 2 }],
        uses: [useOf('src/log', 1), useOf('src/tax', 1)],
      }),
    );

    expect(plain).toEqual({ toUses: 54, toCards: 78, closed: 66 });
    expect(full).toEqual({ toUses: 122, toCards: 202, closed: 190 });
  });
});

describe('a folder without a changed piece', () => {
  it('says whether its code is unchanged', () => {
    const { folderLevels } = reviewOf(
      packageOf({
        stories: [
          story(modified(symbolIn('src/pay')), {
            ...fullStep(modified(symbolIn('src/book')), 1),
            via: [symbolIn('src/made/client')],
          }),
        ],
        mechanicalChanges: [
          { repoId: REPO, filePath: 'src/made/client.ts', reason: MechanicalReason.generated },
        ],
      }),
    );
    const card = folderLevels[0]?.folders
      .flatMap(({ cards }) => cards)
      .find(({ node }) => node.code.setAside !== undefined);

    expect(otherCodeIn(folder({}))).toBe('Only unchanged code');
    expect(otherCodeIn(folder({ cards: card === undefined ? [] : [card] }))).toBe(
      'Only other code',
    );
  });
});
