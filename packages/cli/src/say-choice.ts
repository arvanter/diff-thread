import type { ChosenProject } from '@diffthread/core';
import { printable } from './printable.js';
import { safeToPaste } from './printed-command.js';

export function comparisonLine({ baseRef, headRef }: { baseRef: string; headRef: string }): string {
  return `diffthread: opening ${printable(headRef)}, compared with ${printable(baseRef)}\n`;
}

export function givenProjectLine(project: string): string {
  return `diffthread: using the project ${printable(project)}\n`;
}

function othersNote(count: number): string {
  if (count === 0) {
    return '';
  }

  return count === 1
    ? '; 1 other changed code file is not in it'
    : `; ${String(count)} other changed code files are not in it`;
}

export function chosenProjectLine(
  { project, otherChangedFiles }: ChosenProject,
  wasAsked: boolean,
): string {
  const option = wasAsked ? safeToPaste(project) : undefined;
  const shortcut = option === undefined ? '' : ` (--project ${option} skips the question)`;

  return `diffthread: using the project ${printable(project)}${shortcut}${othersNote(otherChangedFiles)}\n`;
}
