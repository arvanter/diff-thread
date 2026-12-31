import type { VcsAdapter } from '@diffthread/core';
import type { findRevisions } from '@diffthread/vcs-git';

export interface AdapterWithRoot {
  vcs: VcsAdapter;
  findRevisions: typeof findRevisions;
  /** The top folder of the repository; throws before the adapter has found it. */
  repoRoot: () => string;
}

/** Core gets a folder inside the repository, and says nowhere which one is its top. */
export function rememberRoot(
  { resolveRevisions, ...rest }: VcsAdapter,
  find: typeof findRevisions,
): AdapterWithRoot {
  let found: string | undefined;

  const remembering =
    <Options, Result extends { repoRoot: string }>(look: (options: Options) => Promise<Result>) =>
    async (options: Options): Promise<Result> => {
      const result = await look(options);

      found = result.repoRoot;

      return result;
    };

  return {
    vcs: { ...rest, resolveRevisions: remembering(resolveRevisions) },
    findRevisions: remembering(find),
    repoRoot: () => {
      if (found === undefined) {
        throw new Error('the repository was asked for before the analysis found it (a bug)');
      }

      return found;
    },
  };
}
