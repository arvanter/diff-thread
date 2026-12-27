import type { ReviewPackage } from '@diffthread/core/types';
import { codeAt, linked } from './made-up-change.js';
import { fullStep, modified, packageOf, story, unchanged } from './review-package.js';

/** What the names of the two files of each line begin with. */
export const KindOfLine = {
  solid: 'solid',
  dashed: 'dashed',
  dotted: 'dotted',
  dottedAndOld: 'dottedAndOld',
} as const;

export type KindOfLine = (typeof KindOfLine)[keyof typeof KindOfLine];

export const KINDS_OF_LINE = Object.values(KindOfLine);

/** What `data-old-use` and `data-is-through` say of a line. */
export interface MarksOfLine {
  isOld: boolean;
  isThrough: boolean;
}

const MARKS_OF_LINE: Readonly<Record<KindOfLine, MarksOfLine>> = {
  [KindOfLine.solid]: { isOld: false, isThrough: false },
  [KindOfLine.dashed]: { isOld: true, isThrough: false },
  [KindOfLine.dotted]: { isOld: false, isThrough: true },
  [KindOfLine.dottedAndOld]: { isOld: true, isThrough: true },
};

export function kindOfLine({ isOld, isThrough }: MarksOfLine): KindOfLine | undefined {
  return KINDS_OF_LINE.find(
    (kind) => MARKS_OF_LINE[kind].isOld === isOld && MARKS_OF_LINE[kind].isThrough === isThrough,
  );
}

/**
 * A line of each kind with so many links, between two files of its own: `solid1.ts` and `solid2.ts`.
 * Inside each file are more than four times as many, so that no two files share a box.
 */
export function linesOfEachKind(links: number): ReviewPackage {
  const numbers = Array.from({ length: links }, (_, index) => index);
  const inFile = Array.from({ length: Math.ceil(Math.sqrt(4 * links)) + 2 }, (_, index) => index);
  const files = KINDS_OF_LINE.flatMap((kind) => [`${kind}1`, `${kind}2`]);
  const codeIn = (file: string, index: number): string => `${file}/c${String(index)}`;
  const [first = 'none/none', ...rest] = files.flatMap((file) =>
    inFile.map((index) => codeIn(file, index)),
  );

  const within = files.flatMap((file) =>
    inFile.flatMap((from) =>
      inFile.filter((to) => to !== from).map((to) => `${codeIn(file, from)} > ${codeIn(file, to)}`),
    ),
  );
  const between = KINDS_OF_LINE.flatMap((kind) => {
    const { isOld, isThrough } = MARKS_OF_LINE[kind];
    const sign = isOld ? '-' : '>';

    return numbers.flatMap((index) => {
      const from = codeIn(`${kind}1`, index % inFile.length);
      const to = codeIn(`${kind}2`, Math.floor(index / inFile.length));
      const middle = `${kind}Between/c${String(index)}`;

      return isThrough
        ? [`${from} ${sign} ${middle}`, `${middle} ${sign} ${to}`]
        : [`${from} ${sign} ${to}`];
    });
  });

  return packageOf({
    stories: [
      story(modified(codeAt(first)), ...rest.map((name) => fullStep(modified(codeAt(name)), 1))),
    ],
    edgeUses: linked(...within, ...between),
    context: {
      symbols: KINDS_OF_LINE.filter((kind) => MARKS_OF_LINE[kind].isThrough).flatMap((kind) =>
        numbers.map((index) => unchanged(codeAt(`${kind}Between/c${String(index)}`), 1)),
      ),
      edges: [],
      frontier: [],
    },
  });
}
