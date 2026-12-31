import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import {
  EdgeKind,
  Side,
  UnresolvedReason,
  type Edge,
  type EdgeUse,
  type SymbolId,
  type Walkthrough,
} from '@diffthread/core/types';
import { afterEach, describe, expect, it } from 'vitest';
import { GapsSection } from '../../src/lists/gaps-section.js';
import { reviewOf } from '../../src/model/review.js';
import { itemsOf, partNamed, textOf } from '../helpers/page-text.js';
import {
  gap,
  hunkOf,
  modified,
  packageOf,
  story,
  symbolAt,
  useAt,
} from '../helpers/review-package.js';
import { showSection } from '../helpers/section-page.js';
import { cells } from '../helpers/shown-code.js';

const refund = symbolAt('src/refund.ts', 'refund');
const page = symbolAt('src/page.ts', 'Page.<template>');
const FOLLOW = 'Links it couldn’t follow';

afterEach(() => {
  cleanup();
});

function show(parts: Partial<Walkthrough> = {}): HTMLElement {
  return showSection(GapsSection, reviewOf(packageOf(parts)));
}

function found(from: SymbolId, uses: EdgeUse[], extra: Partial<Edge> = {}) {
  const edge = { ...gap(from, 'send(...)', UnresolvedReason.interfaceMember), ...extra } as Edge;

  return { edge, uses };
}

describe('gaps section: links it couldn’t follow', () => {
  it('groups them by reason, with the reason in plain words and how many there are', () => {
    show({
      edgeUses: [
        found(refund, [useAt(3)]),
        found(refund, [useAt(4)], { reason: UnresolvedReason.callbackParameter }),
        found(refund, [useAt(5)], { toHint: 'save(...)' }),
      ],
    });

    const throughInterface = partNamed('Through an interface 2');

    expect(partNamed(FOLLOW).contains(throughInterface)).toBe(true);
    expect(textOf(throughInterface)).toContain('not which code is behind it');
    expect(itemsOf(throughInterface)).toHaveLength(2);
    expect(itemsOf(partNamed('Passed in as a parameter 1'))).toHaveLength(1);
  });

  it('gives the text of each, what kind of use it is, the piece it is in and where', () => {
    show({
      stories: [story(modified(refund))],
      edgeUses: [
        found(refund, [useAt(41), useAt(60)]),
        found(page, [useAt(2, { filePath: 'src/page.html' })], { kind: EdgeKind.reference }),
        found(refund, [useAt(7, { side: Side.base })], { kind: EdgeKind.typeUsage }),
      ],
    });

    expect(itemsOf(partNamed('Through an interface 3'))).toEqual([
      'send(...) A call in refund, story 1. src/refund.ts, lines 41, 60',
      'send(...) A reference in template of Page. src/page.html, line 2',
      'send(...) A type in refund, story 1. src/refund.ts, line 7 in the old code',
    ]);
  });

  it('says a gap is somewhere in the template when its line is not known', () => {
    const file = { filePath: 'src/page.html' };

    show({
      edgeUses: [
        found(page, [useAt(1, { ...file, exact: false })]),
        found(page, [useAt(1, { ...file, exact: false }), useAt(7, file)], { toHint: 'b(...)' }),
      ],
    });

    expect(itemsOf(partNamed('Through an interface 2'))).toEqual([
      'send(...) A call in template of Page. src/page.html, somewhere in the template',
      'b(...) A call in template of Page. src/page.html, line 7 and somewhere in the template',
    ]);
  });
});

describe('gaps section: to the code', () => {
  const edgeUses = [found(refund, [useAt(41)]), found(page, [useAt(2)])];
  const links = (): (string | null)[][] =>
    screen.queryAllByRole('link').map((link) => [textOf(link), link.getAttribute('href')]);

  it('links to the map from the piece that each gap is in', () => {
    show({ stories: [story(modified(refund))], edgeUses });

    expect(links()).toEqual([
      ['refund', '#map'],
      ['template of Page', '#map'],
    ]);
  });

  it('has no such link in a change without stories, which has no map', () => {
    show({ edgeUses });

    expect(itemsOf(partNamed(FOLLOW))).toHaveLength(2);
    expect(links()).toEqual([]);
  });

  it('opens the lines of a change that fits nowhere below it, and closes them again', () => {
    show({ unclassifiedChanges: [modified(refund, hunkOf('src/refund.ts', 1, 1))] });

    const button = screen.getByRole('button', { name: 'refund', expanded: false });

    fireEvent.click(button);

    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(cells(within(partNamed('Changes that fit nowhere')).getByRole('table'))).toEqual([
      ['9 lines were left out here'],
      ['10', '', '−removed', 'line 0'],
      ['', '10', '+added', 'line 0'],
      ['The file may go on here: the rest was left out'],
    ]);

    fireEvent.click(button);

    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('gaps section: the rest', () => {
  it('lists the warnings of the run and the changes that fit nowhere', () => {
    const { metadata } = packageOf().walkthrough;

    show({
      metadata: { ...metadata, warnings: ['2 package imports did not resolve in head'] },
      unclassifiedChanges: [modified(refund, hunkOf('src/refund.ts', 2, 1))],
    });

    expect(itemsOf(partNamed('Limits on this run'))).toEqual([
      '2 package imports did not resolve in head',
    ]);
    expect(textOf(partNamed('Changes that fit nowhere'))).toContain('a bug in DiffThread');
    expect(itemsOf(partNamed('Changes that fit nowhere'))).toEqual([
      'refund function, changed src/refund.ts:10, 2 lines added, 1 removed',
    ]);
  });

  it('says so in words when a part is empty', () => {
    const shown = show();

    expect(textOf(partNamed(FOLLOW))).toContain('None in the changed code.');
    expect(textOf(partNamed('Limits on this run'))).toContain('None.');
    expect(textOf(partNamed('Changes that fit nowhere'))).toContain(
      'None. Every changed line is in a story or set aside.',
    );
    expect(shown.querySelectorAll('li')).toHaveLength(0);
  });

  it('says that unchanged code is not checked for gaps', () => {
    expect(textOf(show())).toContain('Gaps in unchanged code are not listed.');
  });
});
