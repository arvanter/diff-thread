import { useMemo, type JSX } from 'react';
import type { PanelList } from '../../code/panel-head.js';
import type { FileGroup } from '../../model/file-groups.js';
import { linkCount } from '../../model/group-links.js';
import { amount } from '../../text/amounts.js';
import { CodeName } from '../../text/code-text.js';
import type { ShownMap } from '../drawn-map.js';
import { MapKind } from '../map-state.js';
import type { GroupLine } from './group-layout.js';
import { wholeTitle } from './group-text.js';

const GroupName = ({ group }: { group: FileGroup }): JSX.Element => (
  <b>
    {group.namedAfter === undefined ? (
      wholeTitle(group)
    ) : (
      <CodeName symbol={group.namedAfter.node.code.symbol} />
    )}
  </b>
);

const Entries = ({ lines }: { lines: readonly GroupLine[] }): JSX.Element => (
  <ul className="code-list">
    {lines.map(({ link }, index) => (
      <li key={index}>
        <GroupName group={link.first} /> and <GroupName group={link.second} />,{' '}
        {amount(linkCount(link), 'link')}
      </li>
    ))}
  </ul>
);

export interface LinesBehind {
  count: number;
  list: PanelList;
}

/** Undefined while each line of the map has a free way. The same value for as long as the places are. */
export function useLinesBehind(map: ShownMap): LinesBehind | undefined {
  const layout = map.kind === MapKind.group ? map.layout : undefined;

  return useMemo(() => {
    const lines = layout?.lines.filter(({ hasFreeWay }) => !hasFreeWay) ?? [];

    return lines.length === 0
      ? undefined
      : {
          count: lines.length,
          list: {
            title: 'Lines behind boxes',
            about:
              'These lines found no free way between the boxes, so they run straight, behind any box in their way.',
            contentName: 'Lines and their boxes',
            content: <Entries lines={lines} />,
          },
        };
  }, [layout]);
}
