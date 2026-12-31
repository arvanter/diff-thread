import { AnalysisAbortedError, type AnalyzeOptions } from '@diffthread/core';
import type { AnalysisRequest } from './analysis-options.js';
import type { CliDeps } from './cli-deps.js';
import { comparisonLine, givenProjectLine } from './say-choice.js';

export type Comparison = Pick<AnalyzeOptions, 'vcs' | 'repoRoot' | 'baseRef' | 'headRef'>;

async function lookUp(
  { flags, given: { what } }: AnalysisRequest,
  deps: CliDeps,
  signal: AbortSignal,
): ReturnType<CliDeps['findRevisions']> {
  try {
    return await deps.findRevisions({
      repoRoot: deps.cwd(),
      ...(what !== undefined ? { what } : {}),
      ...(flags.base !== undefined ? { baseRef: flags.base } : {}),
      ...(flags.head !== undefined ? { headRef: flags.head } : {}),
      signal,
    });
  } catch (error) {
    throw signal.aborted || (error instanceof Error && error.name === 'AbortError')
      ? new AnalysisAbortedError({ cause: error })
      : error;
  }
}

export async function findComparison(
  request: AnalysisRequest,
  deps: CliDeps,
  signal: AbortSignal,
): Promise<Comparison> {
  const {
    flags,
    given: { what },
  } = request;

  if (what !== undefined && flags.head !== undefined) {
    throw new Error(`'${what}' and --head both say what to open: give one of them`);
  }

  if (what === undefined && flags.base !== undefined) {
    return {
      vcs: deps.vcs,
      repoRoot: deps.cwd(),
      baseRef: flags.base,
      ...(flags.head !== undefined ? { headRef: flags.head } : {}),
    };
  }

  const { repoRoot, baseRef, headRef, adapter } = await lookUp(request, deps, signal);

  deps.stderr(comparisonLine({ baseRef, headRef }));

  if (flags.project !== undefined) {
    deps.stderr(givenProjectLine(flags.project));
  }

  return { vcs: adapter, repoRoot, baseRef, headRef };
}
