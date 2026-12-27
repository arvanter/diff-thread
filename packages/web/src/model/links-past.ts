import { codeKey, type CodeRef } from './code-refs.js';
import { lookupBy, uniqueBy } from './collections.js';
import type { Connection } from './connections.js';

/** Where a link leads that goes from code with a card to code without one: the next code with a card. */
export interface LinkPast {
  from: CodeRef;
  /** Can be the code it starts from. */
  to: CodeRef;
  /** The link that it starts with, to the code without a card. */
  start: Connection;
  /** Whether each way there that starts with that link has one that only the old code had. */
  isOldUse: boolean;
}

type HasCard = (code: CodeRef) => boolean;

type LinksFrom = (key: ReturnType<typeof codeKey>) => readonly Connection[];

function reachedPast(link: Connection, linksFrom: LinksFrom, hasCard: HasCard): CodeRef[] {
  const passed = [link.to];
  const seen = new Set(passed.map(codeKey));
  const reached: CodeRef[] = [];

  for (const code of passed) {
    for (const { to } of linksFrom(codeKey(code))) {
      if (hasCard(to)) {
        reached.push(to);
      } else if (!seen.has(codeKey(to))) {
        seen.add(codeKey(to));
        passed.push(to);
      }
    }
  }

  return uniqueBy(reached, codeKey);
}

/**
 * In the order of the links it starts with, and for each the nearest code first. Two links can lead
 * to the same code, one of them as an old use and the other not.
 */
export function linksPast(links: readonly Connection[], hasCard: HasCard): LinkPast[] {
  const linksFrom = lookupBy(links, ({ from }) => codeKey(from));
  const newLinksFrom = lookupBy(links, ({ from, isOldUse }) =>
    isOldUse ? undefined : codeKey(from),
  );

  return links
    .filter(({ from, to }) => hasCard(from) && !hasCard(to))
    .flatMap((link) => {
      const inNewCode = new Set(
        link.isOldUse ? [] : reachedPast(link, newLinksFrom, hasCard).map(codeKey),
      );

      return reachedPast(link, linksFrom, hasCard).map((to) => ({
        from: link.from,
        to,
        start: link,
        isOldUse: !inNewCode.has(codeKey(to)),
      }));
    });
}
