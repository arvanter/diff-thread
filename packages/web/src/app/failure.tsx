import type { JSX } from 'react';
import { NoAnswerError } from '../host/review-host.js';
import { SourceText } from '../text/source-text.js';

export function failureTitle(error: unknown): string {
  return error instanceof NoAnswerError
    ? 'DiffThread doesn’t answer'
    : 'This change can’t be shown';
}

const NoAnswer = (): JSX.Element => (
  <p>
    The <code>diffthread view</code> command that opened this page has probably stopped. Run{' '}
    <code>diffthread view</code> again and open the address it prints. Give it the same{' '}
    <code>--base</code> as before.
  </p>
);

const BrokenAnswer = ({ error }: { error: unknown }): JSX.Element => (
  <>
    <p>
      The analysis went well, but this page can’t show its result. That is a bug in DiffThread, not
      in the change. Please report it with this message:
    </p>
    <p>
      <SourceText>{error instanceof Error ? error.message : String(error)}</SourceText>
    </p>
  </>
);

export const Failure = ({ error }: { error: unknown }): JSX.Element => (
  <main className="column">
    <h1>{failureTitle(error)}</h1>
    {error instanceof NoAnswerError ? <NoAnswer /> : <BrokenAnswer error={error} />}
  </main>
);
