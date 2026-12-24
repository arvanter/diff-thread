import { FactKind, symbolIdToKey, type FrontierEntry } from '@diffthread/core/types';
import { codeKey, type CodeRef } from './code-refs.js';
import { lookupBy, uniqueBy } from './collections.js';
import type { FactGroup } from './facts.js';
import type { GapGroup } from './gaps.js';

export interface CardFact {
  kind: FactKind;
  /** How many facts of this kind there are about the code: several circles can close at one piece. */
  count: number;
  /** How many pieces of code use it, for `widely-used`. */
  users?: number;
}

export interface CardNotes {
  /** Each kind once, the warnings first; `gap` for each card with a text in `gaps`. */
  facts: CardFact[];
  /** The text of each use that couldn't be followed, once. */
  gaps: string[];
  /** Each circle that closes at the code, as in `FoundFact`; present when there is one. */
  circles?: CodeRef[][];
  /** Present where loading stopped, with the number of callers left out when it is known. */
  stop?: { hiddenCallers?: number };
}

export interface NoteSources {
  facts: readonly FactGroup[];
  gaps: readonly GapGroup[];
  frontier: readonly FrontierEntry[];
}

function factsAbout(
  groups: readonly FactGroup[],
): (code: CodeRef, gaps: readonly string[]) => CardFact[] {
  const kinds = groups.map(({ kind, found }) => ({
    kind,
    factsOf: lookupBy(found, ({ code }) => codeKey(code)),
  }));

  return (code, gaps) =>
    kinds.flatMap(({ kind, factsOf }) => {
      const about = factsOf(codeKey(code));
      const users = about.find((fact) => fact.users !== undefined)?.users;
      const count =
        about.length === 0 && kind === FactKind.gap && gaps.length > 0 ? 1 : about.length;

      return count === 0 ? [] : [{ kind, count, ...(users === undefined ? {} : { users }) }];
    });
}

function gapTextsIn(groups: readonly GapGroup[]): (code: CodeRef) => string[] {
  const gapsOf = lookupBy(
    groups.flatMap(({ gaps }) => gaps),
    ({ code }) => codeKey(code),
  );

  return (code) => {
    const texts = gapsOf(codeKey(code)).map(({ text }) => text);

    return uniqueBy(texts, (text) => text);
  };
}

function circlesIn(groups: readonly FactGroup[]): (code: CodeRef) => CodeRef[][] {
  const factsOf = lookupBy(
    groups.flatMap(({ found }) => found),
    ({ code }) => codeKey(code),
  );

  return (code) =>
    factsOf(codeKey(code)).flatMap(({ circle }) => (circle === undefined ? [] : [circle]));
}

export function cardNotes(sources: NoteSources): (code: CodeRef) => CardNotes {
  const factsOf = factsAbout(sources.facts);
  const gapsOf = gapTextsIn(sources.gaps);
  const circlesOf = circlesIn(sources.facts);
  const stops = new Map(
    sources.frontier.map(({ symbol, hiddenCallers }) => [
      symbolIdToKey(symbol),
      hiddenCallers === undefined ? {} : { hiddenCallers },
    ]),
  );

  return (code) => {
    const stop = stops.get(symbolIdToKey(code.symbol));
    const gaps = gapsOf(code);
    const circles = circlesOf(code);

    return {
      facts: factsOf(code, gaps),
      gaps,
      ...(circles.length === 0 ? {} : { circles }),
      ...(stop === undefined ? {} : { stop }),
    };
  };
}
