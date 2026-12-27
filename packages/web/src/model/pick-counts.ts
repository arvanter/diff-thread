import { SymbolKind } from '@diffthread/core/types';
import type { CardNotes } from './card-notes.js';
import { codeKey, type CodeRef } from './code-refs.js';
import { LinkWay } from './link-way.js';
import { isDirect, type PassedCode, type Reach } from './reach.js';

export interface PickCount {
  pieces: number;
  /** Whether there may be more, because not all links are known or can be shown. */
  isAtLeast: boolean;
}

export interface DirectCount extends PickCount {
  /** Whether code without a card, which isn't counted, is linked directly. */
  hasCodeWithoutCard: boolean;
}

export interface PickCounts {
  /** A piece that uses the pick and is used by it counts in both. */
  usedBy: DirectCount;
  uses: DirectCount;
  furtherOn: PickCount;
}

export type NotesOf = (code: CodeRef) => Pick<CardNotes, 'gaps' | 'stop'>;

export function pickCounts({ picked, reached, passed }: Reach, notesOf: NotesOf): PickCounts {
  const mayHaveMoreUsers = (code: CodeRef): boolean =>
    code.piece === undefined ||
    code.piece.change.kind === SymbolKind.module ||
    notesOf(code).stop !== undefined;

  const mayUseMore = (code: CodeRef): boolean => {
    const { gaps, stop } = notesOf(code);
    const isOnlyForCallers = stop?.hiddenCallers !== undefined;

    return code.piece === undefined || gaps.length > 0 || (stop !== undefined && !isOnlyForCallers);
  };

  const pickedKeys = new Set(picked.map(codeKey));
  const direct = reached.filter(isDirect);

  const countOf = (way: PassedCode['way'], mayMiss: (code: CodeRef) => boolean): DirectCount => {
    const hasCodeWithoutCard = passed.some(
      (one) => one.way === way && pickedKeys.has(codeKey(one.before)),
    );

    return {
      pieces: direct.filter((one) => one.way === way || one.way === LinkWay.both).length,
      isAtLeast: hasCodeWithoutCard || picked.some(mayMiss),
      hasCodeWithoutCard,
    };
  };

  const usedBy = countOf(LinkWay.in, mayHaveMoreUsers);
  const uses = countOf(LinkWay.out, mayUseMore);

  return {
    usedBy,
    uses,
    furtherOn: {
      pieces: reached.length - direct.length,
      isAtLeast:
        usedBy.isAtLeast ||
        uses.isAtLeast ||
        passed.length > 0 ||
        reached.some(
          ({ card: { node }, stepsIn, stepsOut }) =>
            (stepsIn !== undefined && mayHaveMoreUsers(node.code)) ||
            (stepsOut !== undefined && mayUseMore(node.code)),
        ),
    },
  };
}
