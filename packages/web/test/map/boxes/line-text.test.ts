import { describe, expect, it } from 'vitest';
import type { ReviewPackage } from '@diffthread/core/types';
import { groupLayouts } from '../../../src/map/boxes/group-layout.js';
import { lineLabel } from '../../../src/map/boxes/line-text.js';
import { pickOnGroups } from '../../../src/map/boxes/pick-on-groups.js';
import { CardMode } from '../../../src/map/card-text.js';
import type { GroupLink } from '../../../src/model/group-links.js';
import { PickedKind, linksOfLine, type Picked } from '../../../src/model/paths.js';
import { reviewOf } from '../../../src/model/review.js';
import { aroundAPick } from '../../helpers/around-a-pick.js';
import { found } from '../../helpers/found.js';
import { linkedFiles } from '../../helpers/linked-files.js';
import { renamed } from '../../helpers/renamed.js';

interface Lines {
  labelOf: (first: string, second: string, picked?: Picked) => string;
  lineOf: (first: string, second: string) => GroupLink;
  file: (name: string) => Picked;
}

function linesOf(reviewPackage: ReviewPackage): Lines {
  const review = reviewOf(reviewPackage);
  const { groups, links } = review.groupedFiles;
  const layout = groupLayouts({ groups, links })(CardMode.compact);
  const holds = (name: string, { files }: GroupLink['first']): boolean =>
    files.some(({ path }) => path === `src/${name}.ts`);
  const lineOf: Lines['lineOf'] = (one, other) =>
    found(
      links.find(
        ({ first, second }) =>
          (holds(one, first) && holds(other, second)) ||
          (holds(other, first) && holds(one, second)),
      ),
    );

  return {
    lineOf,
    labelOf: (first, second, picked) => {
      const line = lineOf(first, second);

      return lineLabel(line, picked && pickOnGroups(review, layout, picked)?.standingOf(line));
    },
    file: (name) => ({
      kind: PickedKind.file,
      file: found(
        groups.flatMap(({ files }) => files).find(({ path }) => path === `src/${name}.ts`),
      ),
    }),
  };
}

describe('the name of a line', () => {
  const { labelOf } = linesOf(aroundAPick());

  it('says what it links, and how often each side uses the other', () => {
    expect(labelOf('b', 'p')).toBe(
      'b3 and p1, 5 links: p1 references b3 3 times, b3 references p1 2 times',
    );
  });

  it('says it once for one link', () => {
    expect(labelOf('u', 'p')).toBe('p1 and u1, 1 link: u1 references p1 once');
  });

  it('says that only the old code had it, or that it runs through unchanged code', () => {
    expect(labelOf('p', 'o')).toBe(
      'p1 and o1, 1 link: p1 referenced o1 once, only in the old code',
    );
    expect(labelOf('p', 't')).toBe(
      'p1 and t1, 1 link: p1 references t1 once, through unchanged code',
    );
  });

  it('keeps what only the old code had apart from what there is now', () => {
    const { labelOf: labelIn } = linesOf(
      linkedFiles(['a', 'b', 'c'], 'a/a1 > b/b1', 'b/b2 - a/a2', 'a/a1 > c/c1', 'a/a2 - c/c1'),
    );

    expect(labelIn('a', 'b')).toBe(
      'a2 and b1, 2 links: b1 referenced a2 once, a2 references b1 once, 1 of its links is only in the old code',
    );
    expect(labelIn('a', 'c')).toBe(
      'a2 and c1, 2 links: a2 references c1 2 times, 1 of its links is only in the old code',
    );
  });

  it('gives the files where both boxes have the same name', () => {
    const { labelOf: labelIn } = linesOf(renamed(aroundAPick(), 'u1', 'p1'));

    expect(labelIn('u', 'p')).toBe(
      'p1 in src/p.ts and p1 in src/u.ts, 1 link: p1 in src/u.ts references p1 in src/p.ts once',
    );
  });
});

describe('the name of a line beside a pick', () => {
  const { labelOf, lineOf, file } = linesOf(aroundAPick());
  const after = (first: string, second: string, picked: Picked): string =>
    labelOf(first, second, picked).slice(labelOf(first, second).length);

  it('says how it stands to the pick, and how many pieces of code take part', () => {
    expect(after('u', 'p', file('p'))).toBe(', incoming, 1 step away, referenced by 1');
    expect(after('o', 'p', file('p'))).toBe(', outgoing, 1 step away, references 1');
    expect(after('b', 'p', file('p'))).toBe(
      ', both ways, 1 step away, referenced by 2, references 3',
    );
  });

  it('says how many steps away one further on is', () => {
    expect(after('w', 'u', file('p'))).toBe(', incoming, further on, 2 steps away');
    expect(after('o', 'd', file('p'))).toBe(', outgoing, further on, 2 steps away');
  });

  it('says both ways further on', () => {
    const { labelOf: labelIn, file: fileIn } = linesOf(
      linkedFiles(['a', 'b', 'c'], 'b/b1 > a/a1', 'a/a1 > b/b2', 'c/c1 > b/b1', 'b/b2 > c/c2'),
    );

    expect(labelIn('b', 'c', fileIn('a'))).toMatch(/, both ways, further on, 2 steps away$/u);
  });

  it('says nothing more when it has nothing to do with the pick', () => {
    expect(after('z', 'o', file('p'))).toBe('');
  });

  it('says that it is picked, also by one of its links, and nothing of the others', () => {
    const line = lineOf('b', 'p');
    const [only] = linksOfLine({ kind: PickedKind.groups, line });

    expect(after('b', 'p', { kind: PickedKind.groups, line })).toBe(', picked');
    expect(after('b', 'p', { kind: PickedKind.groups, line, only: found(only) })).toBe(', picked');
    expect(after('u', 'p', { kind: PickedKind.groups, line })).toBe('');
  });
});
