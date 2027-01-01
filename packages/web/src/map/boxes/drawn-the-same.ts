import { PLAIN, isSameLook, type FrameLook } from '../../ui/frame.js';

interface OnTheMap {
  look?: FrameLook;
  /** Whether each card of a file was reviewed. */
  marks?: readonly boolean[];
}

function areSameMarks(one: readonly boolean[] = [], other: readonly boolean[] = []): boolean {
  return one.length === other.length && one.every((mark, index) => mark === other[index]);
}

/** Whether a file or a card on the map can stay as it is drawn. */
export function isDrawnTheSame<Props extends OnTheMap>(before: Props, after: Props): boolean {
  const names = Object.keys({ ...before, ...after }) as (keyof Props)[];

  return names.every((name) => {
    switch (name) {
      case 'look':
        return isSameLook(before.look ?? PLAIN, after.look ?? PLAIN);
      case 'marks':
        return areSameMarks(before.marks, after.marks);
      default:
        return before[name] === after[name];
    }
  });
}
