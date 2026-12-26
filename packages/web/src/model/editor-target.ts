import { Side, type FileCode, type ReviewPackage } from '@diffthread/core/types';
import type { EditorPlace } from '../host/review-host.js';
import type { CodeFile, CodeFiles } from './code-files.js';
import { isOnlyInOldCode, type CodeRef } from './code-refs.js';
import type { CodeSpot } from './code-spots.js';
import { fileKey, type RepoFile } from './repo-files.js';

const FIRST_LINE = 1;

/** Why the editor can't open some code, whatever stands on disk. */
export const NoTarget = {
  /** Only the old version has the code. */
  removed: 'removed',
  /** The package doesn't hold the new text of its file. */
  noText: 'no-text',
} as const;

export type NoTarget = (typeof NoTarget)[keyof typeof NoTarget];

export interface EditorTarget extends EditorPlace {
  filePath: string;
}

/** What the editor opens for some code: at a place in it, or else at the line under its title. */
export type ToOpen = (code: CodeRef, spot?: CodeSpot) => EditorTarget | NoTarget;

/** By the path that their new code has. */
function numbersOf(sources: readonly FileCode[]): ReadonlyMap<string, number> {
  return new Map(
    sources.flatMap(({ repoId, head }, number) =>
      head !== undefined && 'text' in head
        ? [[fileKey({ repoId, filePath: head.filePath }), number]]
        : [],
    ),
  );
}

/** Where an old line was: at the new line after it, or else at the last one. */
function newLineAt({ rows, rowAt }: CodeFile, oldLine: number): number {
  const index = rowAt(Side.base, oldLine) ?? rows.length;
  const next = rows.slice(index).find(({ head }) => head !== undefined);
  const last = rows.slice(0, index).reverse();

  return next?.head ?? last.find(({ head }) => head !== undefined)?.head ?? FIRST_LINE;
}

function deletedIn(sources: readonly FileCode[]): ReadonlySet<string> {
  return new Set(
    sources.flatMap(({ repoId, base, head }) =>
      base === undefined || head !== undefined
        ? []
        : [fileKey({ repoId, filePath: base.filePath })],
    ),
  );
}

export function editorTargets({ sources }: ReviewPackage, files: CodeFiles): ToOpen {
  const numbers = numbersOf(sources);
  const deleted = deletedIn(sources);

  const targetAt = (file: RepoFile, line: number): EditorTarget | NoTarget => {
    const key = fileKey(file);
    const number = numbers.get(key);

    if (number === undefined) {
      return deleted.has(key) ? NoTarget.removed : NoTarget.noText;
    }

    return { number, filePath: file.filePath, line };
  };

  const targetInOldCode = (file: RepoFile, oldLine: number): EditorTarget | NoTarget => {
    const changed = files.at(file, Side.base) ?? files.listedAs(file);

    return changed === undefined
      ? targetAt(file, oldLine)
      : targetAt(changed, newLineAt(changed, oldLine));
  };

  return (code, spot) => {
    const { repoId } = code.symbol;
    const { filePath, line = FIRST_LINE, isOldCode } = code.place;

    if (spot?.side === Side.head) {
      return targetAt({ repoId, filePath: spot.filePath }, spot.start.line);
    }

    if (isOnlyInOldCode(code)) {
      return NoTarget.removed;
    }

    if (spot !== undefined) {
      return targetInOldCode({ repoId, filePath: spot.filePath }, spot.start.line);
    }

    return isOldCode
      ? targetInOldCode({ repoId, filePath }, line)
      : targetAt({ repoId, filePath }, line);
  };
}
