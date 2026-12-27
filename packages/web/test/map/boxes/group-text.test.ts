import { describe, expect, it } from 'vitest';
import {
  NO_LINK_FOUND,
  cardCount,
  groupTitle,
  type GroupTitle,
} from '../../../src/map/boxes/group-text.js';
import { fileGroups, type FileGroup } from '../../../src/model/file-groups.js';
import { madeUpChange } from '../../helpers/made-up-change.js';

function groupsOf(...cards: string[]): FileGroup[] {
  const { codes, links } = madeUpChange(cards);

  return fileGroups(codes, links);
}

/** Of a group that is named after code with that name. */
const titleFor = (name: string): GroupTitle[] =>
  madeUpChange([`any/${name}`]).codes.map((namedAfter) => groupTitle({ namedAfter }));

describe('the title of a group', () => {
  it('is the name of the code that it is named after', () => {
    expect(titleFor('countWithFact')).toEqual([
      {
        name: { shown: 'countWithFact', whole: 'countWithFact' },
      },
    ]);
    expect(titleFor('RefundService.create')).toEqual([
      {
        name: { shown: 'RefundService.create', whole: 'RefundService.create' },
      },
    ]);
  });

  it('says which part of a component that is', () => {
    expect(titleFor('OrdersComponent.<template>')).toEqual([
      {
        part: 'template of',
        name: { shown: 'OrdersComponent', whole: 'OrdersComponent' },
      },
    ]);
  });

  it('has 34 letters at most, and keeps the own name of a method', () => {
    const method = 'NotificationControllerFactory.createEverything';
    const func = 'createNotificationControllerFactories';

    expect(titleFor(method)).toEqual([
      {
        name: { shown: '…ontrollerFactory.createEverything', whole: method },
      },
    ]);
    expect(titleFor(func)).toEqual([
      {
        name: { shown: 'createNotificationControllerFacto…', whole: func },
      },
    ]);
  });

  it('counts the words before the name in', () => {
    expect(titleFor('NotificationControllerFactory.<template>')).toEqual([
      {
        part: 'template of',
        name: { shown: 'NotificationControlle…', whole: 'NotificationControllerFactory' },
      },
    ]);
  });

  it('keeps the end of a file name, where that is the name', () => {
    const { codes } = madeUpChange(['administration-dashboard.component/<module>']);

    expect(codes.map((namedAfter) => groupTitle({ namedAfter }))).toEqual([
      {
        part: 'top-level code of',
        name: { shown: '…rd.component.ts', whole: 'administration-dashboard.component.ts' },
      },
    ]);
  });

  it('says so for the files on their own', () => {
    expect(groupsOf('one/a', 'two/b').map(groupTitle)).toEqual([
      { name: { shown: 'Files on their own', whole: 'Files on their own' } },
    ]);
  });
});

describe('the files on their own', () => {
  it('say why they are there', () => {
    expect(NO_LINK_FOUND).toBe('no link found to others on the map');
  });
});

describe('the number of cards of a group', () => {
  it('is given in words', () => {
    expect(groupsOf('one/a').map(cardCount)).toEqual(['1 card']);
    expect(groupsOf('one/a', 'two/b').map(cardCount)).toEqual(['2 cards']);
  });
});
