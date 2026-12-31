export const GitErrorCode = {
  gitNotFound: 'git-not-found',
  gitTooOld: 'git-too-old',
  notARepo: 'not-a-repo',
  unknownRef: 'unknown-ref',
  noMergeBase: 'no-merge-base',
  noMainBranch: 'no-main-branch',
  nothingToCompare: 'nothing-to-compare',
  noPullRequest: 'no-pull-request',
  remoteUnreachable: 'remote-unreachable',
  noAccess: 'no-access',
  gitFailed: 'git-failed',
} as const;

export type GitErrorCode = (typeof GitErrorCode)[keyof typeof GitErrorCode];

export class GitError extends Error {
  readonly code: GitErrorCode;
  readonly detail: string | undefined;

  constructor(code: GitErrorCode, message: string, detail?: string) {
    super(message);
    this.name = 'GitError';
    this.code = code;
    this.detail = detail;
  }
}
