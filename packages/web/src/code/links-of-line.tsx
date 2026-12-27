import type { JSX } from 'react';
import { groupName } from '../map/boxes/group-text.js';
import { lineInWords } from '../map/pick/pick-text.js';
import type { LinkedCards } from '../model/card-links.js';
import type { FileGroup } from '../model/file-groups.js';
import type { GroupLink } from '../model/group-links.js';
import { endsOf } from '../model/paths.js';
import { TextWithNames } from '../text/code-text.js';
import { linkInWords } from '../text/code-words.js';
import type { PanelList } from './panel-head.js';

type LinkOpener = (link: LinkedCards) => void;

interface OneWayProps {
  from: FileGroup;
  to: FileGroup;
  links: readonly LinkedCards[];
  onOpen: LinkOpener;
}

const OneWay = ({ from, to, links, onOpen }: OneWayProps): JSX.Element | null =>
  links.length === 0 ? null : (
    <section className="part-of-list">
      <h3>
        <TextWithNames words={['From ', groupName(from), ' to ', groupName(to)]} />
      </h3>
      <ol>
        {links.map((link, index) => (
          <li key={index} data-now={index}>
            <button
              type="button"
              className="row"
              onClick={() => {
                onOpen(link);
              }}
            >
              <span className="row-title">
                <TextWithNames words={linkInWords({ ...endsOf(link), isOldUse: link.isOldUse })} />
                {link.isThrough ? ' through unchanged code' : null}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );

/** What the panel shows of a line of the map with several links. */
export function linksOfLineList(line: GroupLink, onOpen: LinkOpener): PanelList {
  const { first, second, toFirst, toSecond } = line;

  return {
    title: <TextWithNames words={lineInWords(line)} />,
    about: 'Pick a link to read its code.',
    contentName: 'Links behind the line',
    content: (
      <>
        <OneWay from={first} to={second} links={toSecond} onOpen={onOpen} />
        <OneWay from={second} to={first} links={toFirst} onOpen={onOpen} />
      </>
    ),
  };
}
