import { ChangeKind, type FactKind } from '@diffthread/core/types';
import type { JSX } from 'react';
import { amountOfPieces } from './amounts.js';
import { Circle } from './circle.js';
import type { CircleOpener, CodeOpener } from './code/panel-actions.js';
import { CodeLink } from './code-link.js';
import { CodeLine } from './code-text.js';
import { MapLink } from './map-link.js';
import type { CodeRef } from './model/code-refs.js';
import type { FactGroup, FoundFact } from './model/facts.js';
import { Section, goToSection } from './section.js';
import { FACT_WORDS } from './words.js';

/** What the facts lead to on the map. */
export interface FactLinks {
  /** Shows only the cards with one kind of fact. */
  onShow: (kind: FactKind) => void;
  onOpenCode: CodeOpener;
  onOpenCircle: CircleOpener;
}

interface FoundProps {
  found: FoundFact;
  links: FactLinks | undefined;
}

const Found = ({ found: { code, circle, users }, links }: FoundProps): JSX.Element => {
  const linkTo = (linked: CodeRef): JSX.Element => (
    <CodeLink code={linked} onOpen={links?.onOpenCode} />
  );

  if (circle !== undefined) {
    return (
      <>
        <Circle circle={circle} nameOf={linkTo} />
        {links === undefined ? null : (
          <button
            type="button"
            className="text-link"
            onClick={() => {
              links.onOpenCircle(code, circle);
              goToSection(Section.map);
            }}
          >
            Follow this circle on the map
          </button>
        )}
      </>
    );
  }

  const verb = code.piece?.change.change === ChangeKind.removed ? 'was used by' : 'used by';

  return (
    <>
      <CodeLine code={code} name={linkTo(code)} />
      {users === undefined ? null : `, ${verb} ${amountOfPieces(users)}`}
    </>
  );
};

interface FactDetailsProps {
  group: FactGroup;
  /** Absent in a change without a map. */
  links: FactLinks | undefined;
}

export const FactDetails = ({ group: { kind, found }, links }: FactDetailsProps): JSX.Element => {
  const { title, meaning } = FACT_WORDS[kind];

  return (
    <details>
      <summary className="row">
        <span className="row-title">{title}</span> <b>{found.length}</b>
      </summary>
      <div className="details-body">
        <p className="note">{meaning}</p>
        {found.length === 0 ? (
          <p>None in this change.</p>
        ) : (
          <ul className="code-list">
            {found.map((fact, index) => (
              <li key={index}>
                <Found found={fact} links={links} />
              </li>
            ))}
          </ul>
        )}
        {found.length === 0 || links === undefined ? null : (
          <p>
            <MapLink
              onOpen={() => {
                links.onShow(kind);
              }}
            >
              Show only these on the map
            </MapLink>
          </p>
        )}
      </div>
    </details>
  );
};
