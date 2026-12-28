import type { JSX } from 'react';
import { boxNames, groupLineInWords } from '../map/pick/pick-text.js';
import type { LinkedCards } from '../model/card-links.js';
import type { LineLinks } from '../model/group-links.js';
import { endsOf, type PickedLine } from '../model/paths.js';
import { TextWithNames } from '../text/code-text.js';
import { linkInWords, nameInWords, type WordsNamesAndPaths } from '../text/code-words.js';
import { isSecondPress } from '../ui/second-press.js';
import type { PanelList } from './panel-head.js';

type LinkOpener = (link: LinkedCards) => void;

/** The names that several pieces of code have, each in a file of its own. */
function sharedNames({ toFirst, toSecond }: LineLinks): ReadonlySet<string> {
  const pieces = new Set([...toFirst, ...toSecond].flatMap(({ from, to }) => [from, to]));
  const names = [...pieces].map(({ node }) => nameInWords(node.code.symbol));

  return new Set(names.filter((name, index) => names.indexOf(name) !== index));
}

function rowWords(link: LinkedCards, shared: ReadonlySet<string>): WordsNamesAndPaths {
  const { isOldUse, isThrough, toOpen } = link;
  const isOldAlone = !isThrough && !isOldUse && toOpen.isOldUse;
  const words = linkInWords({ ...endsOf(link), isOldUse: isOldUse || isOldAlone });

  return [
    ...words.flatMap((word): WordsNamesAndPaths =>
      typeof word !== 'string' && shared.has(nameInWords(word))
        ? [word, ' in ', { path: word.filePath }]
        : [word],
    ),
    ...(isThrough ? [' through unchanged code'] : []),
    ...(isOldAlone ? [', now through unchanged code'] : []),
  ];
}

interface OneWayProps {
  title: WordsNamesAndPaths;
  links: readonly LinkedCards[];
  shared: ReadonlySet<string>;
  onOpen: LinkOpener;
}

const OneWay = ({ title, links, shared, onOpen }: OneWayProps): JSX.Element | null =>
  links.length === 0 ? null : (
    <section className="part-of-list">
      <h3>
        <TextWithNames words={title} />
      </h3>
      <ol>
        {links.map((link, index) => (
          <li key={index} data-now={index}>
            <button
              type="button"
              className="row"
              onClick={(event) => {
                if (!isSecondPress(event)) {
                  onOpen(link);
                }
              }}
            >
              <span className="row-title">
                <TextWithNames words={rowWords(link, shared)} />
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );

/** What the panel shows of a line of the map with several links. */
export function linksOfLineList(line: PickedLine['line'], onOpen: LinkOpener): PanelList {
  const { first, second } = boxNames(line);
  const each = { shared: sharedNames(line), onOpen };

  return {
    title: <TextWithNames words={groupLineInWords(line)} />,
    about: 'Pick a link to read its code.',
    contentName: 'Links behind the line',
    content: (
      <>
        <OneWay title={['From ', ...first, ' to ', ...second]} links={line.toSecond} {...each} />
        <OneWay title={['From ', ...second, ' to ', ...first]} links={line.toFirst} {...each} />
      </>
    ),
  };
}
