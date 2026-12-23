import { ChangeKind } from '@diffthread/core/types';
import type { JSX } from 'react';
import { amountOfPieces } from './amounts.js';
import { CodeLine, CodeName } from './code-text.js';
import { isUnchanged, type CodeRef } from './model/code-refs.js';
import type { FactGroup, FoundFact } from './model/facts.js';
import { FACT_WORDS } from './words.js';

function outsideTheStories(code: CodeRef): string {
  if (code.piece !== undefined) {
    return '';
  }

  return isUnchanged(code) ? ', unchanged code' : ', not in a story';
}

const Circle = ({ circle }: { circle: readonly CodeRef[] }): JSX.Element => (
  <ol className="circle">
    {circle.map((code, index) => (
      <li key={index}>
        {index === 0 ? null : 'uses '}
        {index === circle.length - 1 ? (
          <>
            <CodeName symbol={code.symbol} /> again
          </>
        ) : (
          <CodeLine code={code} />
        )}
        {outsideTheStories(code)}
      </li>
    ))}
  </ol>
);

const Found = ({ found: { code, circle, users } }: { found: FoundFact }): JSX.Element => {
  if (circle !== undefined) {
    return <Circle circle={circle} />;
  }

  const verb = code.piece?.change.change === ChangeKind.removed ? 'was used by' : 'used by';

  return (
    <>
      <CodeLine code={code} />
      {users === undefined ? null : `, ${verb} ${amountOfPieces(users)}`}
    </>
  );
};

export const FactDetails = ({ group: { kind, found } }: { group: FactGroup }): JSX.Element => {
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
                <Found found={fact} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
};
