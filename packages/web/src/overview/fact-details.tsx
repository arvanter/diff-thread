import { ChangeKind, type FactKind, type UnresolvedTestImport } from '@diffthread/core/types';
import type { JSX } from 'react';
import { amount, amountOfPieces } from '../text/amounts.js';
import { Circle } from '../ui/circle.js';
import type { CircleOpener, CodeOpener } from '../code/panel-actions.js';
import { CodeLink } from '../ui/code-link.js';
import { CodeLine } from '../text/code-text.js';
import { MapLink } from '../ui/map-link.js';
import type { CodeRef } from '../model/code-refs.js';
import { lookupBy, uniqueBy } from '../model/collections.js';
import type { FactGroup, FoundFact } from '../model/facts.js';
import { Section, goToSection } from '../app/section.js';
import { SourceText } from '../text/source-text.js';
import { FACT_LIMITS, FACT_WORDS } from '../text/words.js';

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

  const verb =
    code.piece?.change.change === ChangeKind.removed ? 'was referenced by' : 'referenced by';

  return (
    <>
      <CodeLine code={code} name={linkTo(code)} />
      {users === undefined ? null : `, ${verb} ${amountOfPieces(users)}`}
    </>
  );
};

/** An import that some changed tests have. */
interface LostImport {
  first: UnresolvedTestImport;
  moreTests: number;
}

function lostOnce(imports: readonly UnresolvedTestImport[]): LostImport[] {
  const specifierOf = ({ specifier }: UnresolvedTestImport): string => specifier;
  const withSpecifier = lookupBy(imports, specifierOf);

  return uniqueBy(imports, specifierOf).map((first) => ({
    first,
    moreTests: withSpecifier(first.specifier).length - 1,
  }));
}

const NotGiven = ({ imports }: { imports: readonly LostImport[] }): JSX.Element => (
  <>
    <p>
      This mark is not given in this change. DiffThread couldn’t find out what{' '}
      {imports.length === 1
        ? 'an import in a changed test brings in'
        : `${amount(imports.length, 'import')} in changed tests bring in`}
      , and it could be any changed code:
    </p>
    <ul className="code-list">
      {imports.map(({ first, moreTests }, index) => (
        <li key={index}>
          <span className="code-name">
            <SourceText>{first.specifier}</SourceText>
          </span>{' '}
          in{' '}
          <span className="place">
            <SourceText>{first.filePath}</SourceText>
          </span>
          {moreTests === 0 ? null : ` and ${amount(moreTests, 'more test')}`}
        </li>
      ))}
    </ul>
  </>
);

interface FactDetailsProps {
  group: FactGroup;
  /** Absent in a change without a map. */
  links: FactLinks | undefined;
}

const FoundList = ({ group: { found }, links }: FactDetailsProps): JSX.Element =>
  found.length === 0 ? (
    <p>None in this change.</p>
  ) : (
    <ul className="code-list">
      {found.map((fact, index) => (
        <li key={index}>
          <Found found={fact} links={links} />
        </li>
      ))}
    </ul>
  );

interface FactTitleProps {
  title: string;
  found: number;
  /** Absent when the kind of fact is given. */
  lost: readonly LostImport[] | undefined;
}

const FactTitle = ({ title, found, lost }: FactTitleProps): JSX.Element =>
  lost === undefined ? (
    <>
      <span className="row-title">{title}</span> <b>{found}</b>
    </>
  ) : (
    <span className="row-title">
      {title}
      <span className="visually-hidden">: </span>
      <b className="row-reason">
        not given, as {amount(lost.length, 'import')} couldn’t be followed
      </b>
    </span>
  );

export const FactDetails = ({ group, links }: FactDetailsProps): JSX.Element => {
  const { kind, found, lostImports } = group;
  const { title, meaning } = FACT_WORDS[kind];
  const limits = FACT_LIMITS[kind];
  const lost = lostImports === undefined ? undefined : lostOnce(lostImports);

  return (
    <details>
      <summary className="row">
        <FactTitle title={title} found={found.length} lost={lost} />
      </summary>
      <div className="details-body">
        <p className="note">
          {meaning}
          {limits === undefined ? null : ` ${limits}`}
        </p>
        {lost === undefined ? (
          <FoundList group={group} links={links} />
        ) : (
          <NotGiven imports={lost} />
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
