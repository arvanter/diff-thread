import type { VcsAdapter } from '@diffthread/core';

export interface AdapterWithRoot {
  vcs: VcsAdapter;
  /** The top folder of the repository; throws before the adapter has found it. */
  repoRoot: () => string;
}

/** Core gets a folder inside the repository, and says nowhere which one is its top. */
export function rememberRoot({ resolveRevisions, ...rest }: VcsAdapter): AdapterWithRoot {
  let found: string | undefined;

  return {
    vcs: {
      ...rest,
      resolveRevisions: async (options) => {
        const revisions = await resolveRevisions(options);

        found = revisions.repoRoot;

        return revisions;
      },
    },
    repoRoot: () => {
      if (found === undefined) {
        throw new Error('the repository was asked for before the analysis found it (a bug)');
      }

      return found;
    },
  };
}
