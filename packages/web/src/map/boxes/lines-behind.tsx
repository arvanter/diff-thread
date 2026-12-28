import { useMemo, type JSX } from 'react';
import type { PanelList } from '../../code/panel-head.js';
import { isFile, type FileGroup, type GroupFile } from '../../model/file-groups.js';
import { linkCount } from '../../model/group-links.js';
import type { PickedLine } from '../../model/paths.js';
import { amount } from '../../text/amounts.js';
import { CodeName } from '../../text/code-text.js';
import { SourceText } from '../../text/source-text.js';
import type { ShownMap } from '../drawn-map.js';
import { MapKind } from '../map-state.js';
import { linesWithoutWay } from '../view.js';
import type { FileLine, GroupLayout, GroupLine } from './group-layout.js';
import { wholeTitle } from './group-text.js';

function aboutLines(count: number, box: string, boxes: string): string {
  return count === 1
    ? `This line found no free way between the ${boxes}, so it runs straight, behind any ${box} in its way.`
    : `These lines found no free way between the ${boxes}, so they run straight, behind any ${box} in their way.`;
}

interface EntryProps {
  sharedNames: ReadonlySet<string>;
}

const BoxName = ({ group, sharedNames }: EntryProps & { group: FileGroup }): JSX.Element => {
  const name = wholeTitle(group);
  const symbol = group.namedAfter?.node.code.symbol;

  if (symbol === undefined) {
    return <b>{name}</b>;
  }

  return (
    <>
      <b>
        <CodeName symbol={symbol} />
      </b>
      {sharedNames.has(name) ? (
        <>
          {' '}
          <span className="place">
            in <SourceText>{symbol.filePath}</SourceText>
          </span>
        </>
      ) : null}
    </>
  );
};

/** A file goes by its whole path, which no other has. */
const EndName = ({ end, sharedNames }: EntryProps & { end: FileGroup | GroupFile }): JSX.Element =>
  isFile(end) ? (
    <b>
      <SourceText>{end.path}</SourceText>
    </b>
  ) : (
    <BoxName group={end} sharedNames={sharedNames} />
  );

interface EntriesProps extends EntryProps {
  lines: readonly (GroupLine | FileLine)[];
  onOpenLine: (line: PickedLine['line']) => void;
}

const Entries = ({ lines, sharedNames, onOpenLine }: EntriesProps): JSX.Element => (
  <ul>
    {lines.map(({ link }, index) => (
      <li key={index}>
        <button
          type="button"
          className="row"
          onClick={() => {
            onOpenLine(link);
          }}
        >
          <span className="row-title">
            <EndName end={link.first} sharedNames={sharedNames} /> and{' '}
            <EndName end={link.second} sharedNames={sharedNames} />,{' '}
            {amount(linkCount(link), 'link')}
          </span>
        </button>
      </li>
    ))}
  </ul>
);

function namesOfSeveral(groups: GroupLayout['groups']): ReadonlySet<string> {
  const names = groups.map(({ group }) => wholeTitle(group));

  return new Set(names.filter((name, index) => names.indexOf(name) !== index));
}

export interface LinesBehind {
  count: number;
  list: PanelList;
}

/** Undefined while each line of the map has a free way. The same value for as long as the places are. */
export function useLinesBehind(
  map: ShownMap,
  onOpenLine: (line: PickedLine['line']) => void,
): LinesBehind | undefined {
  const layout = map.kind === MapKind.group ? map.layout : undefined;

  return useMemo(() => {
    const lines = linesWithoutWay(layout);

    if (layout === undefined || lines.length === 0) {
      return undefined;
    }

    const [box, boxes] = lines.some(({ link }) => isFile(link.first))
      ? ['box or file', 'boxes or files']
      : ['box', 'boxes'];

    return {
      count: lines.length,
      list: {
        title: 'Lines behind boxes',
        about: aboutLines(lines.length, box, boxes),
        contentName: `Lines and their ${boxes}`,
        content: (
          <Entries
            lines={lines}
            sharedNames={namesOfSeveral(layout.groups)}
            onOpenLine={onOpenLine}
          />
        ),
      },
    };
  }, [layout, onOpenLine]);
}
