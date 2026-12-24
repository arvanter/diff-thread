import { createContext, useEffect, useMemo, useState } from 'react';
import {
  FileState,
  NoAnswerError,
  type EditorPlace,
  type OpenAnswer,
  type ReviewHost,
} from './review-host.js';

/** The reviewer's own editor and files, as far as the page can know of them. */
export interface Editor {
  /** By the index of a file in the package; empty for one nobody has looked at. */
  stateOf: (file: number) => FileState | undefined;
  open: ReviewHost['openInEditor'];
}

const NO_EDITOR: Editor = {
  stateOf: () => undefined,
  open: async () => Promise.reject(new NoAnswerError('nothing shows this page')),
};

export const EditorContext = createContext(NO_EDITOR);

type States = readonly (FileState | null | undefined)[];

function withState(states: States, { number }: EditorPlace, state: FileState): States {
  const changed = [...states];

  changed[number] = state;

  return changed;
}

export function cannotBeOpened(
  state: FileState | OpenAnswer | null | undefined,
): state is typeof FileState.missing | typeof FileState.outside {
  return state === FileState.missing || state === FileState.outside;
}

/** Goes on without an answer when there is none. Gives back what stops the wait for it. */
function lookAtFiles(host: ReviewHost, onStates: (states: States) => void): () => void {
  let isWanted = true;

  host.lookAtFiles().then(
    (found) => {
      if (isWanted) {
        onStates(found);
      }
    },
    () => undefined,
  );

  return () => {
    isWanted = false;
  };
}

/**
 * Asks at once what stands on disk. When a file can't be opened, it asks again each time the
 * reviewer comes back to the page: they may have switched to the branch that has it.
 */
export function useEditor(host: ReviewHost): Editor {
  const [states, setStates] = useState<States>([]);
  const isSomeOff = states.some(cannotBeOpened);

  useEffect(() => lookAtFiles(host, setStates), [host]);

  useEffect(() => {
    if (!isSomeOff) {
      return undefined;
    }

    let stopLooking = (): void => undefined;

    const lookAgain = (): void => {
      stopLooking();
      stopLooking = lookAtFiles(host, setStates);
    };

    window.addEventListener('focus', lookAgain);

    return () => {
      window.removeEventListener('focus', lookAgain);
      stopLooking();
    };
  }, [host, isSomeOff]);

  return useMemo(
    () => ({
      stateOf: (file) => states[file] ?? undefined,
      open: async (place) => {
        const answer = await host.openInEditor(place);

        if (cannotBeOpened(answer)) {
          setStates((before) => withState(before, place, answer));
        }

        return answer;
      },
    }),
    [host, states],
  );
}
