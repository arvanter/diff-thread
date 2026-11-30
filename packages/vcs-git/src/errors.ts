export type GitErrorCode =
  'git-not-found' | 'git-too-old' | 'not-a-repo' | 'unknown-ref' | 'no-merge-base' | 'git-failed';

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
