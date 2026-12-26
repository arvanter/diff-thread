import { useEffect, useState, type JSX } from 'react';
import { DrawingBoundary } from './drawing-boundary.js';
import { EditorContext, useEditor } from '../host/editor.js';
import { Failure, failureTitle } from './failure.js';
import { Header } from './header.js';
import { reviewOf, type Review } from '../model/review.js';
import type { ReviewHost } from '../host/review-host.js';
import { ReviewPage } from './review-page.js';

const LoadStatus = { loading: 'loading', ready: 'ready', failed: 'failed' } as const;

type LoadState =
  | { status: typeof LoadStatus.loading }
  | { status: typeof LoadStatus.ready; review: Review }
  | { status: typeof LoadStatus.failed; error: unknown };

const LOADING_TITLE = 'Loading the change';

async function loadReview(host: ReviewHost): Promise<LoadState> {
  try {
    return { status: LoadStatus.ready, review: reviewOf(await host.loadPackage()) };
  } catch (error) {
    return { status: LoadStatus.failed, error };
  }
}

function announcement(state: LoadState): string {
  switch (state.status) {
    case LoadStatus.loading:
      return LOADING_TITLE;
    case LoadStatus.ready:
      return 'The change is loaded';
    case LoadStatus.failed:
      return failureTitle(state.error);
  }
}

interface PageProps {
  state: LoadState;
  onError: (error: unknown) => void;
}

const Page = ({ state, onError }: PageProps): JSX.Element => {
  switch (state.status) {
    case LoadStatus.loading:
      return (
        <>
          <Header />
          <main className="column">
            <h1>{LOADING_TITLE}</h1>
          </main>
        </>
      );
    case LoadStatus.ready:
      return (
        <DrawingBoundary onError={onError}>
          <ReviewPage review={state.review} />
        </DrawingBoundary>
      );
    case LoadStatus.failed:
      return (
        <>
          <Header />
          <Failure error={state.error} />
        </>
      );
  }
};

export const App = ({ host }: { host: ReviewHost }): JSX.Element => {
  const [state, setState] = useState<LoadState>({ status: LoadStatus.loading });
  const editor = useEditor(host);

  useEffect(() => {
    let isCurrent = true;

    void loadReview(host).then((loaded) => {
      if (isCurrent) {
        setState(loaded);
      }
    });

    return () => {
      isCurrent = false;
    };
  }, [host]);

  return (
    <>
      <p className="visually-hidden" role="status">
        {announcement(state)}
      </p>
      <EditorContext value={editor}>
        <Page
          state={state}
          onError={(error) => {
            setState({ status: LoadStatus.failed, error });
          }}
        />
      </EditorContext>
    </>
  );
};
