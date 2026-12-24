import type { JSX } from 'react';
import { PickedKind } from '../model/paths.js';
import { LinesOfPath } from './path-lines.js';
import { PathLineKind, type PathLine } from './path-on-map.js';
import type { ShownPath } from './shown-path.js';
import { LINE_SAMPLE } from './story-lines.js';

interface MarkWords {
  on: string;
  off: string;
  /** For a use that only the old code had, whatever kind of line it has. */
  oldUse: string;
  lines: Readonly<Record<PathLineKind, string>>;
}

const FROM_TAG = 'From a tag to the card it stands for';

const PATH_WORDS: MarkWords = {
  on: 'On the path',
  off: 'Not on the path',
  oldUse: 'On the path, a use that only the old code had',
  lines: {
    [PathLineKind.link]: 'A link on the path',
    [PathLineKind.sameCode]: FROM_TAG,
    [PathLineKind.through]: 'On the path, through code that has no card',
  },
};

const CIRCLE_WORDS: MarkWords = {
  on: 'In the circular dependency',
  off: 'Not in the circular dependency',
  oldUse: 'A link of it that only the old code had',
  lines: {
    [PathLineKind.link]: 'A link of the circular dependency',
    [PathLineKind.sameCode]: FROM_TAG,
    [PathLineKind.through]: 'A link of it through code that has no card',
  },
};

interface LineMarkProps extends Pick<PathLine, 'kind' | 'isOldUse'> {
  picked: PickedKind;
  words: string;
}

const LineMark = ({ picked, words, ...line }: LineMarkProps): JSX.Element => (
  <li>
    <svg aria-hidden="true" className="story-lines" data-picked={picked} width={32} height={14}>
      <LinesOfPath
        lines={[
          {
            ...LINE_SAMPLE,
            ...line,
            ...(line.kind === PathLineKind.through ? { middle: { x: 12, y: 7 } } : {}),
          },
        ]}
      />
    </svg>{' '}
    {words}
  </li>
);

/** Explains what is on the map while the reviewer follows something. */
export const PathMarks = ({
  shownPath: {
    picked: { kind: picked },
    onMap: { lines },
  },
}: {
  shownPath: ShownPath;
}): JSX.Element => {
  const words = picked === PickedKind.circle ? CIRCLE_WORDS : PATH_WORDS;
  const kinds = Object.values(PathLineKind).filter((kind) =>
    lines.some((line) => line.kind === kind && !line.isOldUse),
  );

  return (
    <>
      <li>
        <span aria-hidden="true" className="card-sample" data-is-on-path data-picked={picked} />{' '}
        {words.on}
      </li>
      <li>
        <span aria-hidden="true" className="card-sample" data-is-on-path={false} /> {words.off}
      </li>
      {kinds.map((kind) => (
        <LineMark
          key={kind}
          picked={picked}
          kind={kind}
          isOldUse={false}
          words={words.lines[kind]}
        />
      ))}
      {lines.some(({ isOldUse }) => isOldUse) ? (
        <LineMark picked={picked} kind={PathLineKind.link} isOldUse words={words.oldUse} />
      ) : null}
    </>
  );
};
